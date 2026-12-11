import { createPublicClient, http, type Address, type Hex } from 'viem';
import { describe, expect, it, vi } from 'vitest';
import type { PublicPassport } from './api.ts';
import { checksumOf } from './hash.ts';
import { tarAbi } from './tar.ts';
import { verifyPassportVersion } from './verify.ts';

const contractAddress = '0xa51c1fc2f0d1a1b8494ed1fe312d7c3a78ed91c0' as Address;

/** A real seeded passport (version 1), as GET /api/public/passports/:id returns it. */
function passport() {
  return {
    '@context': 'urn:tar:eip155.31337:0xa513e6e4b8f2a923d98304ec87f64353c4d5c853',
    type: 'ProductPassport',
    passportId: 'mk-pa9gv',
    product: { name: 'Mjaltë bliri', category: 'honey', description: 'Linden honey from the Drenica hills' },
    batch: { code: '2026-09-A', productionDate: '2026-09-14', quantity: 120, unit: 'jar 450 g' },
    producer: { name: 'Bletaria Gashi', village: 'Llapushnik', municipality: 'Drenas', country: 'XK', instagram: '@bletaria.gashi' },
    composition: [{ name: 'Linden honey', share: '100%', origin: 'Llapushnik, Drenas' }],
    certificates: [] as unknown[],
    issuedAt: '2026-12-11T17:48:40Z',
  };
}

/** A fake TAR contract that holds only version 1 (index 0), like a freshly registered passport. */
function fakeChain(stored: Hex) {
  return vi.fn(async (_address: Address, index: bigint): Promise<Hex> => {
    if (index !== 0n) throw new Error('TAR: version does not exist');
    return stored;
  });
}

describe('verifyPassportVersion', () => {
  it('untouched data: verified', async () => {
    const data = passport();
    const result = await verifyPassportVersion({ contractAddress, version: 1, data, readChecksum: fakeChain(checksumOf(data)) });
    expect(result.status).toBe('verified');
    expect(result.computedChecksum).toBe(checksumOf(data));
    expect(result.onChainChecksum).toBe(checksumOf(data));
    expect(result.error).toBeUndefined();
  });

  it('tampered value (producer.village changed after registration): mismatch', async () => {
    const data = passport();
    const chain = fakeChain(checksumOf(data));
    data.producer.village = 'Prizren';
    const result = await verifyPassportVersion({ contractAddress, version: 1, data, readChecksum: chain });
    expect(result.status).toBe('mismatch');
    expect(result.computedChecksum).not.toBe(result.onChainChecksum);
  });

  it('added field (organic: true): mismatch', async () => {
    const data = passport();
    const chain = fakeChain(checksumOf(data));
    const result = await verifyPassportVersion({ contractAddress, version: 1, data: { ...data, organic: true }, readChecksum: chain });
    expect(result.status).toBe('mismatch');
  });

  it('removed field (certificates dropped): mismatch', async () => {
    const { certificates: _dropped, ...rest } = passport();
    const result = await verifyPassportVersion({ contractAddress, version: 1, data: rest, readChecksum: fakeChain(checksumOf(passport())) });
    expect(result.status).toBe('mismatch');
  });

  it('key order changed, same values: verified (canonical JSON at work)', async () => {
    const data = passport();
    const reordered = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(data).reverse())));
    reordered.producer = { instagram: '@bletaria.gashi', country: 'XK', municipality: 'Drenas', village: 'Llapushnik', name: 'Bletaria Gashi' };
    expect(Object.keys(reordered)[0]).toBe('issuedAt');
    const result = await verifyPassportVersion({ contractAddress, version: 1, data: reordered, readChecksum: fakeChain(checksumOf(data)) });
    expect(result.status).toBe('verified');
  });

  it('uppercase checksum from the Registry (0xABCD…): verified', async () => {
    const data = passport();
    const stored = checksumOf(data);
    const uppercase = `0x${stored.slice(2).toUpperCase()}` as Hex;
    const result = await verifyPassportVersion({ contractAddress, version: 1, data, readChecksum: fakeChain(uppercase) });
    expect(result.status).toBe('verified');
  });

  it('version numbering: version 1 is read from on-chain index 0n', async () => {
    const data = passport();
    const chain = fakeChain(checksumOf(data));
    await verifyPassportVersion({ contractAddress, version: 1, data, readChecksum: chain });
    expect(chain).toHaveBeenCalledOnce();
    expect(chain).toHaveBeenCalledWith(contractAddress, 0n);
  });

  it('version not on-chain (contract reverts "TAR: version does not exist"): mismatch with an error', async () => {
    const data = passport();
    const result = await verifyPassportVersion({ contractAddress, version: 2, data, readChecksum: fakeChain(checksumOf(data)) });
    expect(result.status).toBe('mismatch');
    expect(result.error).toContain('Version 2 is not on-chain');
    expect(result.onChainChecksum).toBeUndefined();
  });

  it('network failure (fetch failed): unreachable', async () => {
    const result = await verifyPassportVersion({
      contractAddress,
      version: 1,
      data: passport(),
      readChecksum: async () => {
        throw new Error('fetch failed');
      },
    });
    expect(result.status).toBe('unreachable');
    expect(result.error).toContain('fetch failed');
  });

  it('never throws: an invalid version number becomes mismatch, without asking the chain', async () => {
    const chain = fakeChain(checksumOf(passport()));
    const result = await verifyPassportVersion({ contractAddress, version: 0, data: passport(), readChecksum: chain });
    expect(result.status).toBe('mismatch');
    expect(chain).not.toHaveBeenCalled();
  });

  it('never throws: a malformed on-chain value becomes mismatch', async () => {
    const result = await verifyPassportVersion({ contractAddress, version: 1, data: passport(), readChecksum: async () => '0x1234' as Hex });
    expect(result.status).toBe('mismatch');
    expect(result.error).toBeDefined();
  });
});

// ---------- Optional: the whole loop against the real local chain ----------
// Runs only when `pnpm registry`, `pnpm dev` and `pnpm seed` are up; skipped otherwise,
// so `pnpm test` still passes on a machine without Docker.

const apiUrl = 'http://localhost:3000';
const rpcUrl = 'http://localhost:8545';

async function findSeededPassport(): Promise<PublicPassport | undefined> {
  try {
    const signal = AbortSignal.timeout(2_000);
    const list = (await (await fetch(`${apiUrl}/api/passports`, { signal })).json()) as { id: string; chainId: number }[];
    const local = list.find((p) => p.chainId === 31337);
    if (!local) return undefined;
    const res = await fetch(`${apiUrl}/api/public/passports/${local.id}`, { signal });
    if (!res.ok) return undefined;
    // The chain must answer too.
    await createPublicClient({ transport: http(rpcUrl, { retryCount: 0, timeout: 2_000 }) }).getChainId();
    return (await res.json()) as PublicPassport;
  } catch {
    return undefined;
  }
}

const seeded = await findSeededPassport();

describe.skipIf(!seeded)('verifyPassportVersion against the real local chain', () => {
  const client = createPublicClient({ transport: http(rpcUrl, { retryCount: 1, timeout: 8_000 }) });
  const readChecksum = (address: Address, index: bigint) =>
    client.readContract({ address, abi: tarAbi, functionName: 'getChecksum', args: [index] });

  it('every registered version of a seeded passport is verified', async () => {
    const p = seeded!;
    for (const v of p.versions) {
      const result = await verifyPassportVersion({ contractAddress: p.contractAddress as Address, version: v.version, data: v.data, readChecksum });
      expect(result.status, `v${v.version}`).toBe('verified');
    }
  });

  it('a changed village is a mismatch', async () => {
    const p = seeded!;
    const v = p.versions[0]!;
    const data = { ...v.data, producer: { ...v.data.producer, village: 'Prizren' } };
    const result = await verifyPassportVersion({ contractAddress: p.contractAddress as Address, version: v.version, data, readChecksum });
    expect(result.status).toBe('mismatch');
  });

  it('a version that was never registered is a mismatch (real revert)', async () => {
    const p = seeded!;
    const next = p.versions.length + 1;
    const result = await verifyPassportVersion({ contractAddress: p.contractAddress as Address, version: next, data: p.versions[0]!.data, readChecksum });
    expect(result.status).toBe('mismatch');
    expect(result.error).toContain('not on-chain');
  });

  it('an RPC nobody listens on is unreachable', async () => {
    const dead = createPublicClient({ transport: http('http://127.0.0.1:1', { retryCount: 0, timeout: 2_000 }) });
    const p = seeded!;
    const result = await verifyPassportVersion({
      contractAddress: p.contractAddress as Address,
      version: 1,
      data: p.versions[0]!.data,
      readChecksum: (address, index) => dead.readContract({ address, abi: tarAbi, functionName: 'getChecksum', args: [index] }),
    });
    expect(result.status).toBe('unreachable');
  });
});

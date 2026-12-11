import { useEffect, useState } from 'react';
import { createPublicClient, http, type Address, type Hex } from 'viem';
import { tarAbi, verifyPassportVersion, type PublicPassport, type VersionVerification } from '@mik/shared';
import { rpcUrlFor } from '../../chain.ts';

export type Verification =
  | { state: 'checking' }
  | { state: 'done'; results: VersionVerification[]; rpcUrl?: string; checkedAt: Date; error?: string };

/**
 * Verifies every version of a passport in the browser:
 * sha256(JCS(data)) against getChecksum(version - 1), read straight from the TAR contract
 * through VITE_RPC_URL_<chainId>. Our API is never asked whether anything is verified (rule 2).
 *
 * Rerun by changing `run` (the "Check again" button).
 */
export function useVerification(passport: PublicPassport | undefined, run: number): Verification {
  const [verification, setVerification] = useState<Verification>({ state: 'checking' });

  useEffect(() => {
    if (!passport) return;
    let cancelled = false;
    setVerification({ state: 'checking' });
    verifyAll(passport).then(
      (done) => !cancelled && setVerification(done),
      // verifyAll never rejects, but the page must never go blank if it somehow does.
      (err: unknown) =>
        !cancelled &&
        setVerification({ state: 'done', checkedAt: new Date(), results: [], error: String(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, [passport, run]);

  return verification;
}

async function verifyAll(passport: PublicPassport): Promise<Extract<Verification, { state: 'done' }>> {
  const contractAddress = passport.contractAddress as Address;
  const rpcUrl = rpcUrlFor(passport.chainId);

  // Every version is checked the same way; only the reader changes when the chain can't be asked.
  const check = (readChecksum: (address: Address, index: bigint) => Promise<Hex>) =>
    Promise.all(
      passport.versions.map((v) =>
        verifyPassportVersion({ contractAddress, version: v.version, data: v.data, readChecksum }),
      ),
    );
  const cannotAsk = (message: string) => check(async () => Promise.reject(new Error(message)));
  const done = (results: VersionVerification[]) => ({ state: 'done' as const, results, rpcUrl, checkedAt: new Date() });

  if (!rpcUrl) return done(await cannotAsk(`No RPC configured for chain ${passport.chainId}`));

  // Short timeout and a single retry, so a dead RPC turns into ⚠ quickly.
  const client = createPublicClient({ transport: http(rpcUrl, { retryCount: 1, timeout: 8_000 }) });

  // A wrong RPC could point at another chain, where the contract doesn't exist: that would be a false ✗.
  let rpcChainId: number;
  try {
    rpcChainId = await client.getChainId();
  } catch (err) {
    return done(await cannotAsk(`Could not reach ${rpcUrl}: ${shortError(err)}`));
  }
  if (rpcChainId !== passport.chainId) {
    return done(await cannotAsk(`The RPC is chain ${rpcChainId}, this passport is on chain ${passport.chainId}`));
  }

  // Reads run in parallel: only writes to the Registry have to wait in line.
  return done(
    await check((address, index) =>
      client.readContract({ address, abi: tarAbi, functionName: 'getChecksum', args: [index] }),
    ),
  );
}

function shortError(err: unknown): string {
  if (err && typeof err === 'object' && 'shortMessage' in err && typeof err.shortMessage === 'string') {
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : String(err);
}

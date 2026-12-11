/**
 * Registry spike: proves the create -> read -> update -> verify loop against the real
 * Compellio Registry and the chain it writes to. Nothing here is mocked.
 *
 *   docker compose -f infra/registry/docker-compose.yml up -d
 *   pnpm spike
 *
 * Every POST/PUT deploys or calls a contract, so the calls run one after another.
 * Findings go into docs/registry-notes.md.
 */
import { createPublicClient, http, sha256, stringToBytes, toFunctionSelector, type Hex } from 'viem';
import {
  canonicalJson,
  checksumOf,
  checksumsEqual,
  normaliseChecksum,
  onChainVersionIndex,
  parseTarId,
  passportDataSchema,
  tarAbi,
  type PassportData,
} from '@mik/shared';

const REGISTRY_URL = process.env.REGISTRY_URL ?? 'http://localhost:8080';
const RPC_URL = process.env.RPC_URL ?? 'http://localhost:8545';
const CHAIN_ID = Number(process.env.CHAIN_ID ?? 31337);
const ALLOWED_CHAINS = [31337, 127823]; // local anvil, Etherlink Shadownet. Never mainnet.

interface TarResponse {
  id: string;
  receipt: string;
  data: unknown;
  checksum: string;
  version: number;
  _sdHashes: unknown;
}

// ---------- tiny check/report helpers ----------

const results: { name: string; ok: boolean; detail?: string }[] = [];
const findings: string[] = [];

function check(name: string, ok: boolean, detail?: string): boolean {
  results.push({ name, ok, detail });
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  return ok;
}
function finding(text: string) {
  findings.push(text);
  console.log(`  NOTE  ${text}`);
}
function step(title: string) {
  console.log(`\n== ${title}`);
}

// ---------- Registry calls (sequential by construction: every call is awaited) ----------

async function registry(method: 'GET' | 'POST' | 'PUT', path: string, body?: string, accept = 'application/json') {
  const started = Date.now();
  const res = await fetch(`${REGISTRY_URL}${path}`, {
    method,
    headers: { accept, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body,
  });
  const text = await res.text();
  return { status: res.status, text, ms: Date.now() - started };
}

async function registerRaw(body: string, label: string): Promise<{ tar: TarResponse; text: string; ms: number }> {
  const { status, text, ms } = await registry('POST', '/api/v1/TAR', body);
  if (status !== 201) throw new Error(`POST ${label} -> ${status}: ${text.slice(0, 500)}`);
  return { tar: JSON.parse(text) as TarResponse, text, ms };
}

async function updateRaw(tarId: string, body: string): Promise<{ status: number; tar: TarResponse; ms: number }> {
  const { status, text, ms } = await registry('PUT', `/api/v1/TAR/${encodeURIComponent(tarId)}`, body);
  if (status !== 201) throw new Error(`PUT ${tarId} -> ${status}: ${text.slice(0, 500)}`);
  return { status, tar: JSON.parse(text) as TarResponse, ms };
}

async function getJson<T>(path: string): Promise<{ status: number; body: T | undefined; text: string }> {
  const { status, text } = await registry('GET', path);
  return { status, text, body: status === 200 ? (JSON.parse(text) as T) : undefined };
}

// ---------- chain reads ----------

const client = createPublicClient({ transport: http(RPC_URL) });

async function onChainChecksum(address: `0x${string}`, index: bigint): Promise<Hex> {
  return client.readContract({ address, abi: tarAbi, functionName: 'getChecksum', args: [index] });
}

// ---------- test records ----------

/** README "root profile asset schema", unchanged. */
const rootSchema = {
  '@context': {
    '@version': 1.1,
    foaf: 'http://xmlns.com/foaf/0.1/',
    schema: 'http://schema.org/',
    skos: 'http://www.w3.org/2004/02/skos/core#',
    xsd: 'http://www.w3.org/2001/XMLSchema#',
    rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    organization_key: {
      '@id': 'https://gateway.satp.ietf.org/asset_schema_org_key',
      '@context': {
        public_key: { '@id': 'https://gateway.satp.ietf.org/asset_schema_pub_key', '@type': 'schema:string' },
        issued: { '@id': 'https://gateway.satp.ietf.org/asset_schema_key_issued', '@type': 'schema:string' },
      },
    },
    qualities: { '@id': 'https://gateway.satp.ietf.org/asset_schema_qualities' },
  },
  '@id': 'https://gateway.satp.ietf.org/asset_schema/',
};

/** Draft Product Passport asset profile, modelled on the README's DCAP profile. */
function passportProfile(rootTarId: string) {
  const base = 'https://made-in-kosovo.example/passport/';
  return {
    '@context': [
      rootTarId,
      {
        '@version': 1.1,
        asset_schema: 'https://gateway.satp.ietf.org/asset_schema/',
        ProductPassport: `${base}ProductPassport`,
        passportId: { '@id': `${base}passportId`, '@type': 'schema:string' },
        product: { '@id': 'schema:Product' },
        batch: { '@id': `${base}batch` },
        producer: { '@id': 'schema:manufacturer' },
        composition: { '@id': `${base}composition`, '@container': '@list' },
        certificates: { '@id': `${base}certificates`, '@container': '@list' },
        issuedAt: { '@id': 'schema:dateCreated', '@type': 'xsd:dateTime' },
      },
    ],
    '@id': `${base}profile`,
    'schema:title': 'Asset Profile for Made in Kosovo Product Passports',
    'tar:qualities': {
      owner_transferability: 'non transferable',
      network_transferability: 'evm_compatible_network',
      jurisdiction: { ownerJurisdictionScope: { territory: 'Kosovo' } },
    },
  };
}

function passportV1(profileTarId: string): PassportData {
  return passportDataSchema.parse({
    '@context': profileTarId,
    type: 'ProductPassport',
    passportId: 'spike-' + Date.now().toString(36),
    product: { name: 'Mjaltë bliri', category: 'honey', description: 'Linden honey, çdo kavanoz 450 g' },
    batch: { code: '2026-09-A', productionDate: '2026-09-14', quantity: 120, unit: 'jar 450 g' },
    producer: {
      name: 'Bletaria Test',
      village: 'Llapushnik',
      municipality: 'Drenas',
      country: 'XK',
      instagram: '@bletaria.test',
    },
    composition: [{ name: 'Linden honey', share: '100%', origin: 'Llapushnik, Drenas' }],
    certificates: [],
    issuedAt: '2026-12-12T10:00:00Z',
  });
}

// ---------- the spike ----------

async function main() {
  step('Environment');
  if (!ALLOWED_CHAINS.includes(CHAIN_ID)) throw new Error(`Refusing to run on chain ${CHAIN_ID}`);
  const rpcChainId = await client.getChainId();
  check('RPC chain id matches CHAIN_ID', rpcChainId === CHAIN_ID, `rpc=${rpcChainId}`);
  const swagger = await registry('GET', '/swagger/v1/swagger.json');
  check('Registry Swagger reachable', swagger.status === 200, REGISTRY_URL);

  step('1. TAR Profile chain: root asset schema -> passport profile');
  const root = await registerRaw(canonicalJson(rootSchema), 'root schema');
  console.log(`  root schema TAR: ${root.tar.id}  (${root.ms} ms)`);
  const profile = await registerRaw(canonicalJson(passportProfile(root.tar.id)), 'passport profile');
  console.log(`  passport profile TAR: ${profile.tar.id}  (${profile.ms} ms)`);

  step('2. POST passport v1 (body = JCS string)');
  const v1 = passportV1(profile.tar.id);
  const body1 = canonicalJson(v1);
  const local1 = sha256(stringToBytes(body1));
  const created = await registerRaw(body1, 'passport v1');
  const tarId = created.tar.id;
  console.log(`  passport TAR: ${tarId}  (${created.ms} ms)`);
  console.log(`  response keys: ${Object.keys(created.tar).join(', ')}`);
  check('id has format urn:tar:eip155.<chainId>:<address>', /^urn:tar:eip155\.\d+:(0x)?[0-9a-fA-F]{40}$/.test(tarId), tarId);
  const { chainId, contractAddress } = parseTarId(tarId);
  check('chain id in TAR id matches', chainId === CHAIN_ID);
  finding(`address in TAR id ${/:0x/i.test(tarId) ? 'HAS' : 'has NO'} 0x prefix`);
  check('POST returns version 1', created.tar.version === 1, `version=${created.tar.version}`);
  finding(`checksum format from Registry: ${created.tar.checksum}`);
  check('Registry checksum == sha256(body we sent)', checksumsEqual(created.tar.checksum, local1));
  check('canonicalJson(response.data) == body we sent (no fields added)', canonicalJson(created.tar.data) === body1);
  finding(`response JSON text ${created.text.includes('\\u00EB') || created.text.includes('\\u00eb') ? 'ESCAPES ë as \\u00EB' : 'keeps ë literal'}`);

  step('3. Chain reads for v1');
  const code = await client.getCode({ address: contractAddress });
  check('contract has code', !!code && code.length > 2);
  const selector = toFunctionSelector('getChecksum(uint256)');
  check(`deployed bytecode contains getChecksum(uint256) selector ${selector}`, !!code && code.includes(selector.slice(2)));
  const total1 = await client.readContract({ address: contractAddress, abi: tarAbi, functionName: 'totalVersions' });
  check('totalVersions() == 1 after POST', total1 === 1n, `total=${total1}`);
  const chain0 = await onChainChecksum(contractAddress, 0n);
  finding(`getChecksum returns bytes32 as viem Hex: ${chain0}`);
  check('getChecksum(0) == sha256(body v1)  => Registry v1 is on-chain index 0', checksumsEqual(chain0, local1));
  check('onChainVersionIndex(1) == 0n', onChainVersionIndex(1) === 0n);
  let v1IndexOneReverts = false;
  try {
    await onChainChecksum(contractAddress, 1n);
  } catch (e) {
    v1IndexOneReverts = String(e).includes('version does not exist');
  }
  check('getChecksum(1) reverts "TAR: version does not exist" before any update', v1IndexOneReverts);

  step('4. GET latest');
  const latest1 = await getJson<TarResponse>(`/api/v1/TAR/${encodeURIComponent(tarId)}`);
  check('GET /TAR/{id} (URL-encoded id) -> 200', latest1.status === 200, `status=${latest1.status}`);
  const latest1Raw = await getJson<TarResponse>(`/api/v1/TAR/${tarId}`);
  check('GET /TAR/{id} (unencoded id) -> 200', latest1Raw.status === 200, `status=${latest1Raw.status}`);
  check('GET latest returns version 1', latest1.body?.version === 1);
  check('GET latest: canonicalJson(data) == body v1', canonicalJson(latest1.body?.data) === body1);

  step('5. PUT v2 (certificate added, full record)');
  const v2: PassportData = {
    ...v1,
    certificates: [
      { name: 'Certifikatë e cilësisë', issuer: 'Test Issuer', number: 'TEST-0001', issuedOn: '2026-06-01', validUntil: '2027-06-01' },
    ],
    issuedAt: '2026-12-12T11:00:00Z',
  };
  const body2 = canonicalJson(v2);
  const local2 = sha256(stringToBytes(body2));
  const updated = await updateRaw(tarId, body2);
  console.log(`  (${updated.ms} ms)`);
  check('PUT returns 201', updated.status === 201);
  check('PUT keeps the same id', updated.tar.id === tarId, updated.tar.id);
  check('PUT returns version 2', updated.tar.version === 2, `version=${updated.tar.version}`);
  check('PUT checksum == sha256(body v2)', checksumsEqual(updated.tar.checksum, local2));
  const total2 = await client.readContract({ address: contractAddress, abi: tarAbi, functionName: 'totalVersions' });
  check('totalVersions() == 2 after PUT', total2 === 2n, `total=${total2}`);
  check('getChecksum(1) == sha256(body v2)', checksumsEqual(await onChainChecksum(contractAddress, 1n), local2));
  check('getChecksum(0) still == sha256(body v1)', checksumsEqual(await onChainChecksum(contractAddress, 0n), local1));

  step('6. GET versions');
  const latest2 = await getJson<TarResponse>(`/api/v1/TAR/${encodeURIComponent(tarId)}`);
  check('GET latest now returns version 2', latest2.body?.version === 2);
  const ver1 = await getJson<TarResponse>(`/api/v1/TAR/version/${encodeURIComponent(`${tarId}:1`)}`);
  const ver2 = await getJson<TarResponse>(`/api/v1/TAR/version/${encodeURIComponent(`${tarId}:2`)}`);
  check('GET version/{id}:1 -> data v1', ver1.status === 200 && canonicalJson(ver1.body?.data) === body1, `status=${ver1.status}`);
  check('GET version/{id}:2 -> data v2', ver2.status === 200 && canonicalJson(ver2.body?.data) === body2, `status=${ver2.status}`);
  check('version 1 checksum unchanged', !!ver1.body && checksumsEqual(ver1.body.checksum, local1));
  const ver0 = await registry('GET', `/api/v1/TAR/version/${encodeURIComponent(`${tarId}:0`)}`);
  check('GET version/{id}:0 -> 404 (API versions are 1-based)', ver0.status === 404, `status=${ver0.status}`);
  const raw1 = await registry('GET', `/api/v1/TAR/version/raw/${encodeURIComponent(`${tarId}:1`)}`, undefined, 'text/plain');
  check('GET version/raw/{id}:1 (text/plain) == exact body v1', raw1.text === body1, `status=${raw1.status}`);
  const canon1 = await registry('GET', `/api/v1/TAR/version/canonicalized/${encodeURIComponent(`${tarId}:1`)}`, undefined, 'text/plain');
  check('version/canonicalized returns the same raw text (it does not canonicalise)', canon1.text === body1);

  step('7. What exactly does the Registry hash? (non-canonical body)');
  const messy = '{\n  "z": 4.50,\n  "a": "Mjalt\\u00eb \\u00e7",\n  "nested": [[1, 2], {"b": 1e21, "a": -0.0}],\n  "emoji": "🐝"\n}';
  const messyRes = await registerRaw(messy, 'non-canonical');
  const rawHash = sha256(stringToBytes(messy));
  const jcsHash = checksumOf(JSON.parse(messy));
  const hashesRaw = checksumsEqual(messyRes.tar.checksum, rawHash);
  const hashesJcs = checksumsEqual(messyRes.tar.checksum, jcsHash);
  check('Registry checksum == sha256(raw body text)', hashesRaw);
  finding(`Registry checksum ${hashesJcs ? '==' : '!='} sha256(JCS(body)) for a non-canonical body`);
  finding(`JCS of that body: ${canonicalJson(JSON.parse(messy))}`);
  const edgeBody = canonicalJson(JSON.parse(messy));
  const edge = await registerRaw(edgeBody, 'JCS edge cases');
  check('JCS body with floats, 1e+21, -0, nested arrays, ë/ç, emoji: checksum == sha256(JCS)', checksumsEqual(edge.tar.checksum, sha256(stringToBytes(edgeBody))));
  const edgeContract = parseTarId(edge.tar.id).contractAddress;
  check('...and == getChecksum(0) on-chain', checksumsEqual(await onChainChecksum(edgeContract, 0n), sha256(stringToBytes(edgeBody))));
  check('...and canonicalJson(response.data) round-trips', canonicalJson(edge.tar.data) === edgeBody);

  step('8. Tamper detection sanity');
  const tampered = structuredClone(v2);
  tampered.producer.village = 'Prizren';
  check('changed village -> checksum != on-chain v2', !checksumsEqual(checksumOf(tampered), await onChainChecksum(contractAddress, 1n)));

  step('Summary');
  const failed = results.filter((r) => !r.ok);
  console.log(`  ${results.length - failed.length}/${results.length} checks passed`);
  console.log(`  root schema TAR id:      ${root.tar.id}`);
  console.log(`  passport profile TAR id: ${profile.tar.id}   (PASSPORT_PROFILE_TAR_ID)`);
  console.log(`  passport TAR id:         ${tarId}`);
  console.log(`  v1 checksum: ${normaliseChecksum(created.tar.checksum)}`);
  console.log(`  v2 checksum: ${normaliseChecksum(updated.tar.checksum)}`);
  console.log(`  timings: POST ${created.ms} ms, PUT ${updated.ms} ms`);
  if (failed.length) {
    console.log('\nFailed:');
    for (const f of failed) console.log(`  - ${f.name}${f.detail ? ` (${f.detail})` : ''}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('\nSpike aborted:', err);
  process.exitCode = 1;
});

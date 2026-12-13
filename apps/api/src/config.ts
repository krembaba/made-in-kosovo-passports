import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Local anvil and Etherlink Shadownet. Never mainnet (rule 5). */
export const ALLOWED_CHAIN_IDS = [31337, 127823] as const;

export const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));

/** Paths in .env are relative to the repo root, whichever package the process was started from. */
export function fromRepoRoot(path: string): string {
  return isAbsolute(path) ? path : resolve(repoRoot, path);
}

function chainId(): number {
  const id = Number(process.env.CHAIN_ID ?? 31337);
  if (!(ALLOWED_CHAIN_IDS as readonly number[]).includes(id)) {
    throw new Error(`CHAIN_ID=${process.env.CHAIN_ID} is not allowed. Use 31337 (local) or 127823 (Shadownet).`);
  }
  return id;
}

export const config = {
  registryUrl: (process.env.REGISTRY_URL ?? 'http://localhost:8080').replace(/\/+$/, ''),
  chainId: chainId(),
  rpcUrl: process.env.RPC_URL ?? 'http://localhost:8545',
  /** Optional: reuse an existing profile instead of the one the API registers for this chain. */
  profileTarIdOverride: process.env.PASSPORT_PROFILE_TAR_ID || undefined,
  port: Number(process.env.API_PORT ?? 3000),
  databasePath: fromRepoRoot(process.env.DATABASE_PATH ?? 'apps/api/data/passports.sqlite'),
  /** How long to wait for a Registry write to show up on-chain (testnet blocks take a few seconds). */
  chainConfirmTimeoutMs: Number(process.env.CHAIN_CONFIRM_TIMEOUT_MS ?? 60_000),
};

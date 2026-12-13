/**
 * Chain settings the browser uses directly. The public page reads checksums from the chain
 * through these RPCs, never through our API (rule 2).
 */

const env = import.meta.env as Record<string, string | undefined>;

/** RPC for a chain id, from VITE_RPC_URL_<chainId>. Undefined when none is configured. */
export function rpcUrlFor(chainId: number): string | undefined {
  return env[`VITE_RPC_URL_${chainId}`] || undefined;
}

/** Block explorer link on the testnet (VITE_EXPLORER_URL_<chainId>); none for the local chain. */
export function explorerAddressUrl(chainId: number, address: string): string | undefined {
  const base = env[`VITE_EXPLORER_URL_${chainId}`];
  return base ? `${base.replace(/\/+$/, '')}/address/${address}` : undefined;
}

const chainNames: Record<number, string> = {
  31337: 'Local test chain',
  127823: 'Etherlink Shadownet (testnet)',
};

export function chainName(chainId: number): string {
  return chainNames[chainId] ?? `Chain ${chainId}`;
}

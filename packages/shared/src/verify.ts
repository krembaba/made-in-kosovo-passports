import type { Address, Hex } from 'viem';

/**
 * Owner: Shpat. Signature proposal only; implement in shpat/* (with tests).
 *
 * What the spike established (docs/registry-notes.md):
 *  - computed = checksumOf(data)            // sha256(JCS(data)), see hash.ts
 *  - onChain  = getChecksum(onChainVersionIndex(version))  // Registry v1 -> index 0, see tar.ts
 *  - compare with checksumsEqual()          // Registry uses uppercase hex, viem lowercase
 *  - read the chain through the page's own RPC (VITE_RPC_URL_<chainId>), never through our API
 */
export type VersionStatus = 'verified' | 'mismatch' | 'unreachable';

export interface VersionVerification {
  version: number;
  status: VersionStatus;
  computedChecksum: Hex;
  onChainChecksum?: Hex;
  error?: string;
}

export interface VerifyPassportVersionInput {
  contractAddress: Address;
  version: number;
  data: unknown;
  /** Reads getChecksum(index) from the TAR contract, e.g. with viem's readContract. */
  readChecksum: (contractAddress: Address, onChainIndex: bigint) => Promise<Hex>;
}

export async function verifyPassportVersion(_input: VerifyPassportVersionInput): Promise<VersionVerification> {
  throw new Error('verifyPassportVersion: not implemented yet (Shpat)');
}

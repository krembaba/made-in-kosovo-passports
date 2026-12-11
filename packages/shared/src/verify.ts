import { BaseError, ContractFunctionRevertedError, type Address, type Hex } from 'viem';
import { checksumOf, checksumsEqual } from './hash.ts';
import { onChainVersionIndex } from './tar.ts';

/**
 * Decides whether one passport version is the data that was registered on-chain.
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
  /** Undefined only when `data` cannot be represented as JSON at all (then status is 'mismatch'). */
  computedChecksum?: Hex;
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

/**
 * Never throws: every failure becomes a status, so the page can always render.
 *  - verified:    sha256(JCS(data)) equals the on-chain checksum
 *  - mismatch:    the hashes differ, or the chain says this version does not exist
 *  - unreachable: we could not ask the chain (network down, timeout, wrong RPC)
 *
 * `data` is hashed exactly as given. Do not validate or parse it first: zod drops
 * unknown fields, so a field added by tampering would disappear before hashing.
 */
export async function verifyPassportVersion(input: VerifyPassportVersionInput): Promise<VersionVerification> {
  const { contractAddress, version, data, readChecksum } = input;

  let computedChecksum: Hex;
  try {
    computedChecksum = checksumOf(data);
  } catch (err) {
    return { version, status: 'mismatch', error: `The stored data cannot be hashed: ${errorMessage(err)}` };
  }

  let index: bigint;
  try {
    index = onChainVersionIndex(version);
  } catch (err) {
    return { version, status: 'mismatch', computedChecksum, error: errorMessage(err) };
  }

  let onChainChecksum: Hex;
  try {
    onChainChecksum = await readChecksum(contractAddress, index);
  } catch (err) {
    if (isRevert(err)) {
      return { version, status: 'mismatch', computedChecksum, error: `Version ${version} is not on-chain` };
    }
    return { version, status: 'unreachable', computedChecksum, error: errorMessage(err) };
  }

  let equal: boolean;
  try {
    equal = checksumsEqual(computedChecksum, onChainChecksum);
  } catch (err) {
    // The chain answered with something that is not a 32-byte checksum.
    return { version, status: 'mismatch', computedChecksum, onChainChecksum, error: errorMessage(err) };
  }
  return { version, status: equal ? 'verified' : 'mismatch', computedChecksum, onChainChecksum };
}

/** A contract revert means the chain answered ("no such version"); anything else means we couldn't ask. */
function isRevert(err: unknown): boolean {
  if (err instanceof BaseError && err.walk((e) => e instanceof ContractFunctionRevertedError)) return true;
  return errorMessage(err).includes('version does not exist');
}

function errorMessage(err: unknown): string {
  if (err instanceof BaseError) return err.shortMessage;
  if (err instanceof Error) return err.message;
  return String(err);
}

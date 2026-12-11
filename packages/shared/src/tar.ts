import type { Address } from 'viem';

/**
 * Read-only ABI of the TAR contract the Registry deploys (DCAPv2, which extends TAR).
 * Source: compellio/DCAP.Web Contracts/TARContract.cs (embedded TAR.sol / ITAR.sol).
 */
export const tarAbi = [
  {
    type: 'function',
    name: 'getChecksum',
    stateMutability: 'view',
    inputs: [{ name: 'version_', type: 'uint256' }],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'totalVersions',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'hasVersion',
    stateMutability: 'view',
    inputs: [{ name: 'version_', type: 'uint256' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'owner',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
] as const;

/**
 * The REST API numbers versions from 1; the contract numbers them from 0
 * (the constructor pushes the first checksum as version 0).
 * Registry version n  ->  getChecksum(n - 1).
 */
export function onChainVersionIndex(registryVersion: number): bigint {
  if (!Number.isInteger(registryVersion) || registryVersion < 1) {
    throw new Error(`Registry versions start at 1, got ${registryVersion}`);
  }
  return BigInt(registryVersion - 1);
}

export interface ParsedTarId {
  chainId: number;
  contractAddress: Address;
}

/** Parses `urn:tar:eip155.<chainId>:<contractAddress>`. Adds the 0x prefix if the Registry left it out. */
export function parseTarId(tarId: string): ParsedTarId {
  const match = /^urn:tar:eip155\.(\d+):(?:0x)?([0-9a-fA-F]{40})$/.exec(tarId);
  if (!match) throw new Error(`Not a TAR id: ${tarId}`);
  return {
    chainId: Number(match[1]),
    contractAddress: `0x${match[2]}` as Address,
  };
}

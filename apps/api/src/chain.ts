/**
 * The API's own on-chain check after every Registry write. This protects what we *store*; it is
 * never exposed as a "verified" flag. The public page verifies independently through its own RPC (rule 2).
 */
import { createPublicClient, http, type Address, type Hex } from 'viem';
import { checksumsEqual, onChainVersionIndex, tarAbi } from '@mik/shared';
import { UpstreamError } from './errors.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class ChainReader {
  private readonly client;

  constructor(
    rpcUrl: string,
    private readonly confirmTimeoutMs: number,
  ) {
    this.client = createPublicClient({ transport: http(rpcUrl) });
  }

  getChainId(): Promise<number> {
    return this.client.getChainId();
  }

  /**
   * Waits until the contract has `version` versions, then checks that Registry version `version`
   * (on-chain index version - 1) holds `expected`. Polls because on a testnet the transaction may
   * still be in the mempool when the Registry answers.
   */
  async confirmVersion(contractAddress: Address, version: number, expected: Hex): Promise<void> {
    const deadline = Date.now() + this.confirmTimeoutMs;
    let total = 0n;
    for (;;) {
      try {
        total = await this.client.readContract({ address: contractAddress, abi: tarAbi, functionName: 'totalVersions' });
      } catch {
        total = 0n; // contract not deployed/visible yet, or RPC hiccup: keep polling
      }
      if (total >= BigInt(version) || Date.now() > deadline) break;
      await sleep(1000);
    }
    if (total !== BigInt(version)) {
      throw new UpstreamError(
        'chain',
        `TAR ${contractAddress} has ${total} on-chain version(s), expected ${version}. The Registry answered 201 but the chain disagrees.`,
      );
    }
    const onChain = await this.client.readContract({
      address: contractAddress,
      abi: tarAbi,
      functionName: 'getChecksum',
      args: [onChainVersionIndex(version)],
    });
    if (!checksumsEqual(onChain, expected)) {
      throw new UpstreamError('chain', `On-chain checksum for version ${version} is ${onChain}, expected ${expected}.`);
    }
  }
}

import { describe, expect, it } from 'vitest';
import { onChainVersionIndex, parseTarId } from './tar.ts';

describe('parseTarId', () => {
  it('parses the id format the Registry returns today (address with 0x)', () => {
    expect(parseTarId('urn:tar:eip155.31337:0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0')).toEqual({
      chainId: 31337,
      contractAddress: '0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0',
    });
  });

  it('accepts the README format (address without 0x)', () => {
    expect(parseTarId('urn:tar:eip155.127823:073d7a18417bc1feb1c88a342f7e26e6a62745ec')).toEqual({
      chainId: 127823,
      contractAddress: '0x073d7a18417bc1feb1c88a342f7e26e6a62745ec',
    });
  });

  it('rejects anything else', () => {
    expect(() => parseTarId('urn:tar:eip155.31337:0x123')).toThrow();
    expect(() => parseTarId('mk-7f3k2')).toThrow();
  });
});

describe('onChainVersionIndex', () => {
  it('maps Registry version n (1-based) to contract index n - 1 (0-based)', () => {
    expect(onChainVersionIndex(1)).toBe(0n);
    expect(onChainVersionIndex(2)).toBe(1n);
  });

  it('rejects version 0 and non-integers', () => {
    expect(() => onChainVersionIndex(0)).toThrow();
    expect(() => onChainVersionIndex(1.5)).toThrow();
  });
});

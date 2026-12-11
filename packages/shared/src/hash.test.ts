import { describe, expect, it } from 'vitest';
import { canonicalJson, checksumOf, checksumsEqual, normaliseChecksum } from './hash.ts';

describe('canonicalJson (JCS, RFC 8785)', () => {
  it('sorts keys and drops whitespace, so key order does not change the hash', () => {
    const a = { b: 1, a: { d: [1, 2], c: 'x' } };
    const b = { a: { c: 'x', d: [1, 2] }, b: 1 };
    expect(canonicalJson(a)).toBe('{"a":{"c":"x","d":[1,2]},"b":1}');
    expect(checksumOf(a)).toBe(checksumOf(b));
  });

  // Same edge cases the spike pushed through the real Registry (docs/registry-notes.md, step 7).
  it('formats numbers and non-ASCII text the way the spike verified on-chain', () => {
    const value = JSON.parse('{"z": 4.50, "a": "Mjalt\\u00eb \\u00e7", "nested": [[1, 2], {"b": 1e21, "a": -0.0}], "emoji": "🐝"}');
    expect(canonicalJson(value)).toBe('{"a":"Mjaltë ç","emoji":"🐝","nested":[[1,2],{"a":0,"b":1e+21}],"z":4.5}');
  });

  it('rejects values JSON cannot represent', () => {
    expect(() => canonicalJson(undefined)).toThrow();
  });
});

describe('checksums', () => {
  it('compares the Registry (uppercase) and viem (lowercase) formats as equal', () => {
    const registry = '0x57DFC466785ABB1CCD43F6D66FD4394CFDE1B0FEF87C48421E1D2D251272F0F5';
    const viem = '0x57dfc466785abb1ccd43f6d66fd4394cfde1b0fef87c48421e1d2d251272f0f5';
    expect(checksumsEqual(registry, viem)).toBe(true);
    expect(normaliseChecksum(registry.slice(2))).toBe(viem);
  });

  it('changes when one field changes (tamper)', () => {
    const record = { producer: { village: 'Llapushnik' } };
    const tampered = { producer: { village: 'Prizren' } };
    expect(checksumsEqual(checksumOf(record), checksumOf(tampered))).toBe(false);
  });

  it('rejects malformed checksums', () => {
    expect(() => normaliseChecksum('0x1234')).toThrow();
  });
});

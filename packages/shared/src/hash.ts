import canonicalize from 'canonicalize';
import { sha256, stringToBytes, type Hex } from 'viem';

/**
 * JCS (RFC 8785) canonical form of a JSON value.
 *
 * The Registry hashes the raw text of the request body, not a canonical form
 * (see docs/registry-notes.md). We therefore always send this exact string as
 * the POST/PUT body and store it unchanged, so that
 *   sha256(canonicalJson(data)) === on-chain checksum.
 */
export function canonicalJson(value: unknown): string {
  const out = canonicalize(value);
  if (out === undefined) throw new Error('Value cannot be represented as canonical JSON');
  return out;
}

/** SHA-256 over the UTF-8 bytes of the JCS form, as lowercase 0x-prefixed hex. */
export function checksumOf(value: unknown): Hex {
  return sha256(stringToBytes(canonicalJson(value)));
}

/** The Registry returns uppercase hex (0xABCD…), viem returns lowercase. Compare in one form. */
export function normaliseChecksum(checksum: string): Hex {
  const hex = checksum.trim().toLowerCase();
  const prefixed = hex.startsWith('0x') ? hex : `0x${hex}`;
  if (!/^0x[0-9a-f]{64}$/.test(prefixed)) throw new Error(`Not a 32-byte hex checksum: ${checksum}`);
  return prefixed as Hex;
}

export function checksumsEqual(a: string, b: string): boolean {
  return normaliseChecksum(a) === normaliseChecksum(b);
}

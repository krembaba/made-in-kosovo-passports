import { describe, expect, it } from 'vitest';
import type { VersionVerification } from '@mik/shared';
import { formatDate, instagramUrl, readPassport, summarise } from './passportView.ts';

const ok = (version: number): VersionVerification => ({ version, status: 'verified', computedChecksum: '0x00' });
const bad = (version: number): VersionVerification => ({ version, status: 'mismatch', computedChecksum: '0x00' });
const down = (version: number): VersionVerification => ({ version, status: 'unreachable', computedChecksum: '0x00' });

describe('summarise (status banner)', () => {
  it('all versions verified: verified, no extra lines', () => {
    expect(summarise([ok(1), ok(2)])).toEqual({ status: 'verified', latestVersion: 2, olderProblems: [] });
  });

  it('latest fine but an older version tampered: banner still names the older version', () => {
    expect(summarise([bad(1), ok(2)])).toEqual({
      status: 'verified',
      latestVersion: 2,
      olderProblems: ['Version 1 does not match the on-chain record'],
    });
  });

  it('latest tampered: mismatch, whatever order the results come in', () => {
    expect(summarise([bad(2), ok(1)])?.status).toBe('mismatch');
  });

  it('chain down: unreachable, without repeating it for every older version', () => {
    expect(summarise([down(1), down(2)])).toEqual({ status: 'unreachable', latestVersion: 2, olderProblems: [] });
  });

  it('no results: nothing to summarise', () => {
    expect(summarise([])).toBeUndefined();
  });
});

describe('readPassport (tampered data never crashes the page)', () => {
  it('reads a well-formed passport', () => {
    const view = readPassport({
      product: { name: 'Mjaltë bliri', category: 'honey' },
      batch: { code: '2026-09-A', quantity: 120, unit: 'jar 450 g' },
      producer: { village: 'Llapushnik', country: 'XK' },
      composition: [{ name: 'Linden honey', share: '100%', origin: 'Llapushnik, Drenas' }],
      certificates: [],
    });
    expect(view.product.name).toBe('Mjaltë bliri');
    expect(view.batch.quantity).toBe('120');
    expect(view.producer.village).toBe('Llapushnik');
    expect(view.composition).toHaveLength(1);
    expect(view.certificates).toEqual([]);
  });

  it.each([null, 'text', 42, [], { product: 'not an object', composition: 'x', certificates: [null, 3] }])(
    'survives odd data: %j',
    (data) => {
      const view = readPassport(data);
      expect(view.product.name).toBeUndefined();
      expect(Array.isArray(view.composition)).toBe(true);
    },
  );

  it('ignores values that are not text', () => {
    expect(readPassport({ producer: { village: { evil: true }, name: null } }).producer).toMatchObject({
      village: undefined,
      name: undefined,
    });
  });
});

describe('formatting', () => {
  it('formats dates as "11 Dec 2026" and keeps unparseable text as is', () => {
    expect(formatDate('2026-12-11T17:48:44Z')).toBe('11 Dec 2026');
    expect(formatDate('2026-09-14')).toMatch(/^14 Sept? 2026$/); // "Sep" or "Sept" depending on the ICU version
    expect(formatDate('soon')).toBe('soon');
    expect(formatDate(undefined)).toBeUndefined();
  });

  it('links an Instagram handle, and refuses anything that is not a handle', () => {
    expect(instagramUrl('@bletaria.gashi')).toBe('https://instagram.com/bletaria.gashi');
    expect(instagramUrl('javascript:alert(1)')).toBeUndefined();
    expect(instagramUrl(undefined)).toBeUndefined();
  });
});

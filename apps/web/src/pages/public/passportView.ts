import type { VersionStatus, VersionVerification } from '@mik/shared';

/**
 * Display helpers for the public page. Pure (no React, no env), so they are unit-tested.
 *
 * The data shown here may have been tampered with, so its shape is never trusted:
 * every field is read defensively and a missing or odd field renders as nothing, never a crash.
 * (Hashing always uses the untouched `data`; these helpers are for display only.)
 */

type Obj = Record<string, unknown>;

function obj(value: unknown): Obj {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Obj) : {};
}

function list(value: unknown): Obj[] {
  return Array.isArray(value) ? value.map(obj) : [];
}

/** Strings and numbers render as text; anything else (objects, null, booleans) as nothing. */
export function text(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

export interface PassportView {
  product: { name?: string; category?: string; description?: string };
  batch: { code?: string; productionDate?: string; quantity?: string; unit?: string };
  producer: { name?: string; village?: string; municipality?: string; country?: string; instagram?: string };
  composition: { name?: string; share?: string; origin?: string }[];
  certificates: { name?: string; issuer?: string; number?: string; issuedOn?: string; validUntil?: string }[];
}

export function readPassport(data: unknown): PassportView {
  const d = obj(data);
  const product = obj(d.product);
  const batch = obj(d.batch);
  const producer = obj(d.producer);
  return {
    product: { name: text(product.name), category: text(product.category), description: text(product.description) },
    batch: {
      code: text(batch.code),
      productionDate: text(batch.productionDate),
      quantity: text(batch.quantity),
      unit: text(batch.unit),
    },
    producer: {
      name: text(producer.name),
      village: text(producer.village),
      municipality: text(producer.municipality),
      country: text(producer.country),
      instagram: text(producer.instagram),
    },
    composition: list(d.composition).map((c) => ({ name: text(c.name), share: text(c.share), origin: text(c.origin) })),
    certificates: list(d.certificates).map((c) => ({
      name: text(c.name),
      issuer: text(c.issuer),
      number: text(c.number),
      issuedOn: text(c.issuedOn),
      validUntil: text(c.validUntil),
    })),
  };
}

/** "XK" is Kosovo's code in the data. */
export function countryName(code: string | undefined): string | undefined {
  if (code === 'XK') return 'Kosovo';
  return code;
}

/** "@bletaria.gashi" → https://instagram.com/bletaria.gashi. Undefined for anything that isn't a plain handle. */
export function instagramUrl(handle: string | undefined): string | undefined {
  const name = handle?.trim().replace(/^@/, '');
  return name && /^[A-Za-z0-9._]{1,30}$/.test(name) ? `https://instagram.com/${name}` : undefined;
}

/** "2026-12-11T17:48:44Z" or "2026-12-11" → "11 Dec 2026". Unparseable input is shown as it is. */
export function formatDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export const statusLabel: Record<VersionStatus, string> = {
  verified: '✓ Verified',
  mismatch: '✗ Does not match the on-chain record',
  unreachable: '⚠ Could not reach the chain',
};

export const statusShort: Record<VersionStatus, string> = {
  verified: '✓ Verified',
  mismatch: '✗ Does not match',
  unreachable: '⚠ Not checked',
};

export interface Summary {
  /** Status of the latest version; drives the banner colour. */
  status: VersionStatus;
  latestVersion: number;
  /** Extra lines for the banner about older versions, e.g. "Version 1 does not match the on-chain record". */
  olderProblems: string[];
}

/** Banner content from the per-version results. A latest version without a result counts as unreachable. */
export function summarise(results: VersionVerification[]): Summary | undefined {
  if (results.length === 0) return undefined;
  const sorted = [...results].sort((a, b) => b.version - a.version);
  const latest = sorted[0]!;
  const olderProblems = sorted
    .slice(1)
    .filter((r) => r.status !== 'verified' && !(r.status === 'unreachable' && latest.status === 'unreachable'))
    .map((r) =>
      r.status === 'mismatch'
        ? `Version ${r.version} does not match the on-chain record`
        : `Version ${r.version} could not be checked`,
    );
  return { status: latest.status, latestVersion: latest.version, olderProblems };
}

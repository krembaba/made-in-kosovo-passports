import type { FormEvent, ReactNode } from 'react';
import { categories, type Category, type Certificate, type CompositionItem, type PassportData } from '@mik/shared';

/** Form state: everything as strings, converted once on submit. */
export interface PassportFields {
  product: { name: string; category: Category; description: string };
  batch: { code: string; productionDate: string; quantity: string; unit: string };
  composition: CompositionItem[];
  certificates: { name: string; issuer: string; number: string; issuedOn: string; validUntil: string }[];
}

export const emptyComposition = (): CompositionItem => ({ name: '', share: '', origin: '' });
export const emptyCertificate = (): PassportFields['certificates'][number] => ({
  name: '',
  issuer: '',
  number: '',
  issuedOn: '',
  validUntil: '',
});

export function emptyFields(category: Category = 'honey'): PassportFields {
  return {
    product: { name: '', category, description: '' },
    batch: { code: '', productionDate: '', quantity: '', unit: '' },
    composition: [emptyComposition()],
    certificates: [],
  };
}

export function fieldsFromData(data: PassportData): PassportFields {
  return {
    product: { name: data.product.name, category: data.product.category, description: data.product.description ?? '' },
    batch: { ...data.batch, quantity: String(data.batch.quantity) },
    composition: data.composition.map((c) => ({ ...c })),
    certificates: data.certificates.map((c) => ({ ...c, validUntil: c.validUntil ?? '' })),
  };
}

/** The parts of the record the producer edits. Optional fields that are empty are left out, not sent as "". */
export function recordParts(f: PassportFields): Pick<PassportData, 'product' | 'batch' | 'composition' | 'certificates'> {
  const description = f.product.description.trim();
  return {
    product: { name: f.product.name.trim(), category: f.product.category, ...(description ? { description } : {}) },
    batch: {
      code: f.batch.code.trim(),
      productionDate: f.batch.productionDate,
      quantity: Number(f.batch.quantity),
      unit: f.batch.unit.trim(),
    },
    composition: f.composition.map((c) => ({ name: c.name.trim(), share: c.share.trim(), origin: c.origin.trim() })),
    certificates: f.certificates.map(
      ({ validUntil, ...c }): Certificate => ({
        name: c.name.trim(),
        issuer: c.issuer.trim(),
        number: c.number.trim(),
        issuedOn: c.issuedOn,
        ...(validUntil ? { validUntil } : {}),
      }),
    ),
  };
}

interface Props {
  value: PassportFields;
  onChange: (next: PassportFields) => void;
  onSubmit: () => void;
  busy: boolean;
  submitLabel: string;
  busyLabel: string;
  error?: string;
  /** Extra fields above the submit button (e.g. the change note). */
  children?: ReactNode;
}

export function PassportForm({ value, onChange, onSubmit, busy, submitLabel, busyLabel, error, children }: Props) {
  const set = <K extends 'product' | 'batch'>(key: K, part: Partial<PassportFields[K]>) =>
    onChange({ ...value, [key]: { ...value[key], ...part } });
  const setList = <K extends 'composition' | 'certificates'>(key: K, rows: PassportFields[K]) =>
    onChange({ ...value, [key]: rows });
  const setRow = <K extends 'composition' | 'certificates'>(key: K, i: number, part: Partial<PassportFields[K][number]>) =>
    onChange({ ...value, [key]: value[key].map((row, j) => (j === i ? { ...row, ...part } : row)) });
  const removeRow = (key: 'composition' | 'certificates', i: number) =>
    onChange({ ...value, [key]: value[key].filter((_, j) => j !== i) });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) onSubmit();
  };

  return (
    <form className="form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>Product</legend>
        <label>
          Name
          <input required value={value.product.name} onChange={(e) => set('product', { name: e.target.value })} />
        </label>
        <label>
          Category
          <select
            value={value.product.category}
            onChange={(e) => set('product', { category: e.target.value as Category })}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Description <span className="muted">(optional)</span>
          <input value={value.product.description} onChange={(e) => set('product', { description: e.target.value })} />
        </label>
      </fieldset>

      <fieldset disabled={busy}>
        <legend>Batch</legend>
        <div className="row">
          <label>
            Batch code
            <input required value={value.batch.code} onChange={(e) => set('batch', { code: e.target.value })} />
          </label>
          <label>
            Production date
            <input
              required
              type="date"
              value={value.batch.productionDate}
              onChange={(e) => set('batch', { productionDate: e.target.value })}
            />
          </label>
        </div>
        <div className="row">
          <label>
            Quantity
            <input
              required
              type="number"
              min={1}
              step={1}
              value={value.batch.quantity}
              onChange={(e) => set('batch', { quantity: e.target.value })}
            />
          </label>
          <label>
            Unit
            <input
              required
              placeholder="jar 450 g"
              value={value.batch.unit}
              onChange={(e) => set('batch', { unit: e.target.value })}
            />
          </label>
        </div>
      </fieldset>

      <fieldset disabled={busy}>
        <legend>Ingredients / materials</legend>
        {value.composition.map((c, i) => (
          <div className="row" key={i}>
            <label>
              Name
              <input required value={c.name} onChange={(e) => setRow('composition', i, { name: e.target.value })} />
            </label>
            <label className="narrow">
              Share
              <input
                required
                placeholder="100%"
                value={c.share}
                onChange={(e) => setRow('composition', i, { share: e.target.value })}
              />
            </label>
            <label>
              Origin
              <input required value={c.origin} onChange={(e) => setRow('composition', i, { origin: e.target.value })} />
            </label>
            {value.composition.length > 1 && (
              <button type="button" className="link" onClick={() => removeRow('composition', i)}>
                Remove
              </button>
            )}
          </div>
        ))}
        <button type="button" onClick={() => setList('composition', [...value.composition, emptyComposition()])}>
          + Ingredient
        </button>
      </fieldset>

      <fieldset disabled={busy}>
        <legend>Certificates</legend>
        {value.certificates.length === 0 && <p className="muted">None yet.</p>}
        {value.certificates.map((c, i) => (
          <div className="cert" key={i}>
            <div className="row">
              <label>
                Name
                <input required value={c.name} onChange={(e) => setRow('certificates', i, { name: e.target.value })} />
              </label>
              <label>
                Issuer
                <input
                  required
                  value={c.issuer}
                  onChange={(e) => setRow('certificates', i, { issuer: e.target.value })}
                />
              </label>
            </div>
            <div className="row">
              <label>
                Number
                <input
                  required
                  value={c.number}
                  onChange={(e) => setRow('certificates', i, { number: e.target.value })}
                />
              </label>
              <label>
                Issued on
                <input
                  required
                  type="date"
                  value={c.issuedOn}
                  onChange={(e) => setRow('certificates', i, { issuedOn: e.target.value })}
                />
              </label>
              <label>
                Valid until <span className="muted">(optional)</span>
                <input
                  type="date"
                  value={c.validUntil}
                  onChange={(e) => setRow('certificates', i, { validUntil: e.target.value })}
                />
              </label>
            </div>
            <button type="button" className="link" onClick={() => removeRow('certificates', i)}>
              Remove certificate
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setList('certificates', [...value.certificates, emptyCertificate()])}>
          + Certificate
        </button>
      </fieldset>

      {children}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button type="submit" className="primary" disabled={busy}>
        {busy ? busyLabel : submitLabel}
      </button>
    </form>
  );
}

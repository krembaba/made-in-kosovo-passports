import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { PassportDetail } from '@mik/shared';
import { api } from '../../api.ts';
import { useLoad } from '../../useLoad.ts';
import { PassportForm, emptyCertificate, fieldsFromData, recordParts, type PassportFields } from './PassportForm.tsx';
import { QrCode } from './QrCode.tsx';
import { explorerAddressUrl } from '../../chain.ts';
import { publicPassportUrl } from './producerState.ts';

/** Batch detail: QR code for the label, version history, "Add certificate / update" (= a new TAR version). */
export function BatchDetail() {
  const { id = '' } = useParams();
  const [reload, setReload] = useState(0);
  const passport = useLoad(`passport:${id}:${reload}`, () => api.passport(id));

  return (
    <main className="page">
      <p>
        <Link to="/producer">← My batches</Link>
      </p>
      {passport.state === 'loading' && <p className="muted">Loading…</p>}
      {passport.state === 'error' && <p role="alert">{passport.error}</p>}
      {passport.state === 'ready' && <Detail passport={passport.data} onUpdated={() => setReload((n) => n + 1)} />}
    </main>
  );
}

function Detail({ passport, onUpdated }: { passport: PassportDetail; onUpdated: () => void }) {
  const latest = passport.versions.at(-1)!;
  const publicUrl = publicPassportUrl(passport.id);
  const explorer = explorerAddressUrl(passport.chainId, passport.contractAddress);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>
            {passport.productName} <span className="title-sub">· {passport.batchCode}</span>
          </h1>
          <p className="muted">
            Passport <strong className="mono">{passport.id}</strong> · <span className="pill">v{passport.currentVersion}</span>
          </p>
        </div>
        <Link className="button" to={`/p/${passport.id}`}>
          Open the public page →
        </Link>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>QR code for the label</h2>
          <QrCode url={publicUrl} fileName={`passport-${passport.id}.png`} />
        </section>

        <section className="card">
          <h2>Registry record</h2>
          <dl className="facts stacked">
            <dt>TAR id</dt>
            <dd className="mono">{passport.tarId}</dd>
            <dt>Contract</dt>
            <dd className="mono">
              {explorer ? <a href={explorer}>{passport.contractAddress}</a> : passport.contractAddress}
            </dd>
            <dt>Chain</dt>
            <dd>{passport.chainId === 31337 ? '31337 (local test chain)' : passport.chainId}</dd>
          </dl>
        </section>
      </div>

      <section className="card">
        <h2>Versions</h2>
        <ol className="timeline">
          {[...passport.versions].reverse().map((v) => (
            <li key={v.version} value={v.version}>
              <div className="timeline-head">
                <span className="pill">v{v.version}</span> <strong>{v.changeNote ?? '—'}</strong>
              </div>
              <div className="muted small">{v.createdAt.replace('T', ' ').replace('Z', ' UTC')}</div>
              <details>
                <summary>Registered JSON</summary>
                <pre>{JSON.stringify(v.data, null, 2)}</pre>
              </details>
            </li>
          ))}
        </ol>
      </section>

      <UpdateSection passport={passport} latestData={latest.data} onUpdated={onUpdated} />
    </>
  );
}

type Mode = { kind: 'closed' } | { kind: 'open'; fields: PassportFields; changeNote: string };

/** Sends the full record (not a diff) as the next version. The API stamps issuedAt. */
function UpdateSection({
  passport,
  latestData,
  onUpdated,
}: {
  passport: PassportDetail;
  latestData: PassportDetail['versions'][number]['data'];
  onUpdated: () => void;
}) {
  const [mode, setMode] = useState<Mode>({ kind: 'closed' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const open = (withNewCertificate: boolean) => {
    const fields = fieldsFromData(latestData);
    if (withNewCertificate) fields.certificates.push(emptyCertificate());
    setError(undefined);
    setMode({ kind: 'open', fields, changeNote: withNewCertificate ? 'Certificate added' : '' });
  };

  if (mode.kind === 'closed') {
    return (
      <section className="card">
        <h2>Update this passport</h2>
        <p className="muted">Each update is registered as a new TAR version. Older versions stay visible and verifiable.</p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => open(true)}>
            + Add certificate
          </button>
          <button type="button" onClick={() => open(false)}>
            Correct details
          </button>
        </div>
      </section>
    );
  }

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await api.addVersion(passport.id, {
        data: { ...latestData, ...recordParts(mode.fields) },
        changeNote: mode.changeNote.trim(),
      });
      setMode({ kind: 'closed' });
      onUpdated();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2>New version (v{passport.currentVersion + 1})</h2>
      <PassportForm
        value={mode.fields}
        onChange={(fields) => setMode({ ...mode, fields })}
        onSubmit={submit}
        busy={busy}
        error={error}
        submitLabel={`Register version ${passport.currentVersion + 1}`}
        busyLabel="Registering the new version…"
      >
        <fieldset disabled={busy}>
          <legend>What changed?</legend>
          <label>
            Change note (shown in the public history)
            <input
              required
              value={mode.changeNote}
              placeholder="e.g. Corrected the quantity"
              onChange={(e) => setMode({ ...mode, changeNote: e.target.value })}
            />
          </label>
        </fieldset>
      </PassportForm>
      <p className="cancel">
        <button type="button" className="link" disabled={busy} onClick={() => setMode({ kind: 'closed' })}>
          Cancel
        </button>
      </p>
    </section>
  );
}

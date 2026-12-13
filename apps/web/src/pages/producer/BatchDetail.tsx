import { Link, useParams } from 'react-router';
import { api } from '../../api.ts';
import { useLoad } from '../../useLoad.ts';

/** Batch detail: QR code, version history, "Add certificate / update". Skeleton until step 4. */
export function BatchDetail() {
  const { id = '' } = useParams();
  const passport = useLoad(`passport:${id}`, () => api.passport(id));

  return (
    <main className="page">
      <p>
        <Link to="/producer">← My batches</Link>
      </p>
      {passport.state === 'loading' && <p className="muted">Loading…</p>}
      {passport.state === 'error' && <p role="alert">{passport.error}</p>}
      {passport.state === 'ready' && (
        <>
          <h1>
            {passport.data.productName} · {passport.data.batchCode}
          </h1>
          <p>
            Public page: <Link to={`/p/${passport.data.id}`}>/p/{passport.data.id}</Link>
          </p>
          <p className="muted">TAR {passport.data.tarId}</p>
          <h2>Versions</h2>
          <ol>
            {passport.data.versions.map((v) => (
              <li key={v.version}>
                v{v.version}: {v.changeNote ?? '—'} <span className="muted">({v.createdAt})</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </main>
  );
}

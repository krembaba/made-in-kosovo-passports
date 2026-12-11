import { useParams } from 'react-router';
import { api } from '../../api.ts';
import { useLoad } from '../../useLoad.ts';

/**
 * Public passport page, /p/:id (owner: Shpat).
 * Skeleton: shows the API response only. Verification must happen here, in the browser:
 * hash each version's data (checksumOf) and compare with getChecksum(version - 1) read through
 * VITE_RPC_URL_<chainId>. See packages/shared/src/verify.ts and docs/registry-notes.md.
 */
export function PublicPassportPage() {
  const { id = '' } = useParams();
  const passport = useLoad(`public:${id}`, () => api.publicPassport(id));

  return (
    <main className="page">
      {passport.state === 'loading' && <p className="muted">Loading…</p>}
      {passport.state === 'error' && <p role="alert">{passport.error}</p>}
      {passport.state === 'ready' && (
        <>
          <h1>{passport.data.versions.at(-1)?.data.product.name ?? passport.data.id}</h1>
          <p className="muted">Verification not implemented yet.</p>
          <pre>{JSON.stringify(passport.data, null, 2)}</pre>
        </>
      )}
    </main>
  );
}

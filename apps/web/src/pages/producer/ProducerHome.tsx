import { Link } from 'react-router';
import { api } from '../../api.ts';
import { useLoad } from '../../useLoad.ts';

/** Producer home: batch list + "New batch". Skeleton (step 4 adds the producer picker). */
export function ProducerHome() {
  const passports = useLoad('passports', () => api.passports());

  return (
    <main className="page">
      <h1>My batches</h1>
      <p>
        <Link to="/producer/new">+ New batch</Link>
      </p>
      {passports.state === 'loading' && <p className="muted">Loading…</p>}
      {passports.state === 'error' && <p role="alert">{passports.error}</p>}
      {passports.state === 'ready' && (
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Batch</th>
              <th>Version</th>
            </tr>
          </thead>
          <tbody>
            {passports.data.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link to={`/producer/passports/${p.id}`}>{p.productName}</Link>
                </td>
                <td>{p.batchCode}</td>
                <td>v{p.currentVersion}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

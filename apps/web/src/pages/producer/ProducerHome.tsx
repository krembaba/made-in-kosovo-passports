import { Link } from 'react-router';
import { api } from '../../api.ts';
import { useLoad } from '../../useLoad.ts';
import { useSelectedProducer } from './producerState.ts';

/** Producer home: pick the demo producer, see their batches, start a new one. */
export function ProducerHome() {
  const producers = useLoad('producers', api.producers);
  const [producer, selectProducer] = useSelectedProducer(producers.state === 'ready' ? producers.data : undefined);
  const passports = useLoad(`passports:${producer?.id ?? ''}`, () =>
    producer ? api.passports(producer.id) : Promise.resolve([]),
  );

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>My batches</h1>
          <p className="muted">Each batch gets a passport registered on-chain and a QR code for its label.</p>
        </div>
        <Link className="button primary" to="/producer/new">
          + New batch
        </Link>
      </div>
      {producers.state === 'error' && <p role="alert">{producers.error}</p>}
      {producers.state === 'ready' && (
        <label className="picker card">
          <span className="eyebrow">Producer (demo, no login)</span>
          <select value={producer?.id ?? ''} onChange={(e) => selectProducer(e.target.value)}>
            {producers.data.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.village}, {p.municipality}
              </option>
            ))}
          </select>
        </label>
      )}
      {passports.state === 'loading' && <p className="muted">Loading…</p>}
      {passports.state === 'error' && <p role="alert">{passports.error}</p>}
      {passports.state === 'ready' && passports.data.length === 0 && (
        <p className="card empty muted">
          No batches yet. Create the first one: it gets a passport registered on-chain and a QR code.
        </p>
      )}
      {passports.state === 'ready' && passports.data.length > 0 && (
        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Batch</th>
                <th>Version</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {passports.data.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link className="row-link" to={`/producer/passports/${p.id}`}>
                      {p.productName}
                    </Link>
                  </td>
                  <td className="mono">{p.batchCode}</td>
                  <td>
                    <span className="pill">v{p.currentVersion}</span>
                  </td>
                  <td className="muted">{p.createdAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

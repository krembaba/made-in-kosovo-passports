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
      <h1>My batches</h1>
      {producers.state === 'error' && <p role="alert">{producers.error}</p>}
      {producers.state === 'ready' && (
        <label className="picker">
          Producer (demo, no login)
          <select value={producer?.id ?? ''} onChange={(e) => selectProducer(e.target.value)}>
            {producers.data.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.village}, {p.municipality}
              </option>
            ))}
          </select>
        </label>
      )}
      <p>
        <Link className="button primary" to="/producer/new">
          + New batch
        </Link>
      </p>
      {passports.state === 'loading' && <p className="muted">Loading…</p>}
      {passports.state === 'error' && <p role="alert">{passports.error}</p>}
      {passports.state === 'ready' && passports.data.length === 0 && (
        <p className="muted">No batches yet. Create the first one: it gets a passport registered on-chain and a QR code.</p>
      )}
      {passports.state === 'ready' && passports.data.length > 0 && (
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
                  <Link to={`/producer/passports/${p.id}`}>{p.productName}</Link>
                </td>
                <td>{p.batchCode}</td>
                <td>v{p.currentVersion}</td>
                <td>{p.createdAt.slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

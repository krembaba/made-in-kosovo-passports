import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../api.ts';
import { useLoad } from '../../useLoad.ts';
import { PassportForm, emptyFields, recordParts, type PassportFields } from './PassportForm.tsx';
import { useSelectedProducer } from './producerState.ts';

/** "New batch": POST /api/passports → TAR version 1 → batch detail with the QR code. */
export function NewBatch() {
  const navigate = useNavigate();
  const producers = useLoad('producers', api.producers);
  const [producer] = useSelectedProducer(producers.state === 'ready' ? producers.data : undefined);
  const [fields, setFields] = useState<PassportFields>(emptyFields());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  // Default the category to what this producer makes.
  const firstType = producer?.productTypes[0];
  useEffect(() => {
    if (firstType) setFields((f) => ({ ...f, product: { ...f.product, category: firstType } }));
  }, [firstType]);

  const submit = async () => {
    if (!producer) return;
    setBusy(true);
    setError(undefined);
    try {
      const { id } = await api.createPassport({ producerId: producer.id, ...recordParts(fields) });
      navigate(`/producer/passports/${id}`);
    } catch (err) {
      setError(String(err));
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <p>
        <Link to="/producer">← My batches</Link>
      </p>
      <h1>New batch</h1>
      {producers.state === 'error' && <p role="alert">{producers.error}</p>}
      {producer && (
        <>
          <p className="note">
            Producer: <strong>{producer.name}</strong>, {producer.village} ({producer.municipality}). Origin, producer and
            the issue date go into the passport automatically.
          </p>
          <PassportForm
            value={fields}
            onChange={setFields}
            onSubmit={submit}
            busy={busy}
            error={error}
            submitLabel="Create passport"
            busyLabel="Registering on the Compellio Registry… (about 5 s)"
          />
        </>
      )}
    </main>
  );
}

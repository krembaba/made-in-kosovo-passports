import { Link } from 'react-router';

/** "New batch" form. Placeholder until step 4. */
export function NewBatch() {
  return (
    <main className="page">
      <p>
        <Link to="/producer">← My batches</Link>
      </p>
      <h1>New batch</h1>
      <p className="muted">Form comes in build step 4 (POST /api/passports → TAR version 1 → QR code).</p>
    </main>
  );
}

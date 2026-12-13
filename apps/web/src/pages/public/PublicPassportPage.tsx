import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import type { PublicPassport, VersionStatus, VersionVerification } from '@mik/shared';
import { api } from '../../api.ts';
import { chainName, explorerAddressUrl } from '../../chain.ts';
import { useLoad } from '../../useLoad.ts';
import {
  countryName,
  formatDate,
  instagramUrl,
  readPassport,
  statusLabel,
  statusShort,
  summarise,
  type PassportView,
} from './passportView.ts';
import { useVerification, type Verification } from './useVerification.ts';

/**
 * Public passport page, /p/:id: what a buyer sees after scanning the QR code.
 *
 * Our API only delivers the passport JSON. Each version is verified here, in the browser:
 * sha256(JCS(data)) compared with getChecksum(version - 1), read directly from the TAR contract
 * through VITE_RPC_URL_<chainId> (rule 2). The API is never asked whether anything is verified.
 */
export function PublicPassportPage() {
  const { id = '' } = useParams();
  const passport = useLoad(`public:${id}`, () => api.publicPassport(id));

  return (
    <main className="page public">
      {passport.state === 'loading' && <p className="muted">Loading passport…</p>}
      {passport.state === 'error' && <LoadError error={passport.error} id={id} />}
      {passport.state === 'ready' && <Passport passport={passport.data} />}
    </main>
  );
}

function LoadError({ error, id }: { error: string; id: string }) {
  if (/not found/i.test(error)) {
    return (
      <section className="banner banner-unknown" role="alert">
        <p className="banner-title">Passport not found</p>
        <p>
          There is no product passport with the code <strong>{id}</strong>. Check that the QR code or link is complete.
        </p>
      </section>
    );
  }
  return (
    <section className="banner banner-unreachable" role="alert">
      <p className="banner-title">Could not load this passport</p>
      <p>The passport server did not answer. Try again in a moment.</p>
      <p className="muted small">{error.replace(/^Error:\s*/, '')}</p>
    </section>
  );
}

function Passport({ passport }: { passport: PublicPassport }) {
  const [run, setRun] = useState(0);
  const verification = useVerification(passport, run);

  const versions = [...passport.versions].sort((a, b) => b.version - a.version);
  const latest = versions[0];
  const view = readPassport(latest?.data);
  const results = verification.state === 'done' ? verification.results : [];
  const resultFor = (version: number) => results.find((r) => r.version === version);
  const summary = summarise(results);
  const timelineStatus = (version: number) =>
    verification.state === 'checking' ? 'checking' : (resultFor(version)?.status ?? 'unreachable');

  return (
    <>
      <StatusBanner verification={verification} summary={summary} onCheckAgain={() => setRun((n) => n + 1)} />

      {summary?.status === 'mismatch' && (
        <p className="warning" role="alert">
          These details do not match the blockchain record. Do not rely on them.
        </p>
      )}

      {!latest ? (
        <p className="muted">This passport has no versions yet.</p>
      ) : (
        <>
          <ProductSection view={view} />
          <ProducerSection view={view} />
          <CompositionSection view={view} />
          <CertificatesSection view={view} />
        </>
      )}

      <section className="card">
        <h2>Version history</h2>
        <ol className="history timeline">
          {versions.map((v) => (
            <li key={v.version} className={`timeline-${timelineStatus(v.version)}`}>
              <div>
                <div className="timeline-head">
                  <span className="pill">v{v.version}</span> <strong>{v.changeNote ?? 'Update'}</strong>
                </div>
                <div className="muted small">{formatDate(v.createdAt) ?? '—'}</div>
              </div>
              <StatusBadge status={verification.state === 'checking' ? 'checking' : resultFor(v.version)?.status} />
            </li>
          ))}
        </ol>
      </section>

      <HowChecked passport={passport} verification={verification} versions={versions.map((v) => v.version)} />

      <footer className="public-footer">
        Registered through the Compellio Registry as a Tokenised Asset Record. Checked in your browser, directly against
        the blockchain.
      </footer>
    </>
  );
}

// ---------- status ----------

function StatusBanner({
  verification,
  summary,
  onCheckAgain,
}: {
  verification: Verification;
  summary: ReturnType<typeof summarise>;
  onCheckAgain: () => void;
}) {
  if (verification.state === 'checking') {
    return (
      <section className="banner banner-checking" aria-live="polite">
        <span className="banner-icon spinner" aria-hidden="true" />
        <div className="banner-body">
          <p className="banner-title">Checking against the blockchain…</p>
        </div>
      </section>
    );
  }
  if (!summary) {
    return (
      <section className="banner banner-unreachable" role="alert">
        <BannerIcon status="unreachable" />
        <div className="banner-body">
          <p className="banner-title">{withoutIcon(statusLabel.unreachable)}</p>
          {verification.error && <p className="small">{verification.error}</p>}
          <button type="button" onClick={onCheckAgain}>
            Check again
          </button>
        </div>
      </section>
    );
  }
  const latestError = verification.results.find((r) => r.version === summary.latestVersion)?.error;
  return (
    <section className={`banner banner-${summary.status}`} role={summary.status === 'verified' ? 'status' : 'alert'}>
      <BannerIcon status={summary.status} />
      <div className="banner-body">
        <p className="banner-title">{withoutIcon(statusLabel[summary.status])}</p>
        <p className="small">
          {summary.status === 'verified' && `Version ${summary.latestVersion} is exactly the data registered on the blockchain.`}
          {summary.status === 'mismatch' && `Version ${summary.latestVersion} is not the data that was registered on the blockchain.`}
          {summary.status === 'unreachable' && `Version ${summary.latestVersion} could not be checked. ${latestError ?? ''}`}
        </p>
        {summary.olderProblems.map((p) => (
          <p key={p} className="small banner-extra">
            {p.includes('does not match') ? '✗ ' : '⚠ '}
            {p}
          </p>
        ))}
        <button type="button" onClick={onCheckAgain}>
          Check again
        </button>
      </div>
    </section>
  );
}

const bannerIcon: Record<VersionStatus, string> = { verified: '✓', mismatch: '✗', unreachable: '⚠' };

/** The banner shows the status glyph large, in its own circle, so the title drops the glyph. */
function BannerIcon({ status }: { status: VersionStatus }) {
  return (
    <span className="banner-icon" aria-hidden="true">
      {bannerIcon[status]}
    </span>
  );
}

const withoutIcon = (label: string) => label.replace(/^[✓✗⚠]\s*/, '');

function StatusBadge({ status }: { status: VersionStatus | 'checking' | undefined }) {
  if (status === 'checking') return <span className="badge badge-checking">Checking…</span>;
  if (!status) return <span className="badge badge-unreachable">⚠ Not checked</span>;
  return <span className={`badge badge-${status}`}>{statusShort[status]}</span>;
}

// ---------- passport details (from the latest version) ----------

function Facts({ rows, className = '' }: { rows: [string, ReactNode][]; className?: string }) {
  const shown = rows.filter(([, value]) => value !== undefined && value !== null && value !== '');
  if (shown.length === 0) return <p className="muted">No details.</p>;
  return (
    <dl className={`facts ${className}`.trim()}>
      {shown.map(([label, value]) => (
        <div key={label} className="fact">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProductSection({ view }: { view: PassportView }) {
  const { product, batch } = view;
  const quantity = [batch.quantity, batch.unit].filter(Boolean).join(' × ');
  return (
    <section className="card product">
      {product.category && <p className="category">{product.category}</p>}
      <h1 className="product-name">{product.name ?? 'Unnamed product'}</h1>
      {product.description && <p className="description">{product.description}</p>}
      <Facts
        className="stats"
        rows={[
          ['Batch', batch.code],
          ['Produced', formatDate(batch.productionDate)],
          ['Quantity', quantity || undefined],
        ]}
      />
    </section>
  );
}

function ProducerSection({ view }: { view: PassportView }) {
  const { producer } = view;
  const instagram = instagramUrl(producer.instagram);
  const origin = [producer.village, producer.municipality, countryName(producer.country)].filter(Boolean).join(', ');
  return (
    <section className="card">
      <h2>Producer and origin</h2>
      <Facts
        rows={[
          ['Producer', producer.name],
          ['Origin', origin || undefined],
          [
            'Instagram',
            instagram ? (
              <a href={instagram} target="_blank" rel="noopener noreferrer">
                {producer.instagram}
              </a>
            ) : (
              producer.instagram
            ),
          ],
        ]}
      />
    </section>
  );
}

function CompositionSection({ view }: { view: PassportView }) {
  return (
    <section className="card">
      <h2>Composition</h2>
      {view.composition.length === 0 ? (
        <p className="muted">No composition listed.</p>
      ) : (
        <ul className="plain-list">
          {view.composition.map((c, i) => (
            <li key={i}>
              <strong>{c.name ?? 'Unnamed'}</strong>
              {c.share && <> · {c.share}</>}
              {c.origin && <div className="muted small">from {c.origin}</div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CertificatesSection({ view }: { view: PassportView }) {
  return (
    <section className="card">
      <h2>Certificates</h2>
      {view.certificates.length === 0 ? (
        <p className="muted">No certificates yet.</p>
      ) : (
        <ul className="plain-list">
          {view.certificates.map((c, i) => (
            <li key={i} className="certificate">
              <strong>{c.name ?? 'Certificate'}</strong>
              <Facts
                rows={[
                  ['Issuer', c.issuer],
                  ['Number', c.number],
                  ['Issued on', formatDate(c.issuedOn)],
                  ['Valid until', formatDate(c.validUntil)],
                ]}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------- how this was checked ----------

function HowChecked({
  passport,
  verification,
  versions,
}: {
  passport: PublicPassport;
  verification: Verification;
  versions: number[];
}) {
  const explorer = explorerAddressUrl(passport.chainId, passport.contractAddress);
  const results: VersionVerification[] = verification.state === 'done' ? verification.results : [];
  return (
    <section className="card how">
      <h2>How this was checked</h2>
      <p>
        SHA-256 of the passport's canonical JSON (RFC 8785), compared with <code>getChecksum(version − 1)</code> on the TAR
        contract, read directly from the blockchain.
      </p>
      <Facts
        rows={[
          ['TAR id', <span className="mono">{passport.tarId}</span>],
          [
            'Contract',
            <span className="mono">
              {explorer ? (
                <a href={explorer} target="_blank" rel="noopener noreferrer">
                  {passport.contractAddress}
                </a>
              ) : (
                passport.contractAddress
              )}
            </span>,
          ],
          ['Chain', `${chainName(passport.chainId)} (${passport.chainId})`],
          ['Read through', verification.state === 'done' ? verification.rpcUrl ?? 'no RPC configured' : undefined],
          ['Checked at', verification.state === 'done' ? verification.checkedAt.toLocaleTimeString() : undefined],
        ]}
      />
      {versions.map((version) => {
        const r = results.find((x) => x.version === version);
        return (
          <div key={version} className={`hash-row${r ? ` hash-${r.status}` : ''}`}>
            <div className="hash-head">
              <strong>v{version}</strong>
              <StatusBadge status={verification.state === 'checking' ? 'checking' : r?.status} />
            </div>
            <dl className="hashes">
              <dt>Computed</dt>
              <dd className="mono">{r?.computedChecksum ?? '—'}</dd>
              <dt>On-chain</dt>
              <dd className="mono">{r?.onChainChecksum ?? '—'}</dd>
            </dl>
            {r?.error && <p className="small muted">{r.error}</p>}
          </div>
        );
      })}
    </section>
  );
}

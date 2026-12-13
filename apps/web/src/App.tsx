import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { ProducerHome } from './pages/producer/ProducerHome.tsx';
import { NewBatch } from './pages/producer/NewBatch.tsx';
import { BatchDetail } from './pages/producer/BatchDetail.tsx';
import { PublicPassportPage } from './pages/public/PublicPassportPage.tsx';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to="/producer" replace />} />
        {/* Producer side (Dion) */}
        <Route path="/producer" element={<ProducerHome />} />
        <Route path="/producer/new" element={<NewBatch />} />
        <Route path="/producer/passports/:id" element={<BatchDetail />} />
        {/* Public passport page, the QR code target (Shpat) */}
        <Route path="/p/:id" element={<PublicPassportPage />} />
        <Route path="*" element={<p className="page">Not found.</p>} />
      </Route>
    </Routes>
  );
}

/** Shared header. Buyers on /p/:id get no link into the producer screens. */
function Layout() {
  const isPublic = useLocation().pathname.startsWith('/p/');
  const brand = (
    <>
      <Logo />
      <span className="brand-text">
        <span className="brand-name">Made in Kosovo</span>
        <span className="brand-sub">Product passports</span>
      </span>
    </>
  );
  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          {isPublic ? (
            <span className="brand">{brand}</span>
          ) : (
            <Link className="brand" to="/producer">
              {brand}
            </Link>
          )}
          <span className="site-context">{isPublic ? 'Product passport' : 'Producer workspace'}</span>
        </div>
      </header>
      <Outlet />
    </>
  );
}

/** A honeycomb cell with a tick: a passport you can check. */
function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 2.5 28 9.25v13.5L16 29.5 4 22.75V9.25Z" fill="#d4a72c" />
      <path d="m10.5 16.4 3.7 3.7 7.6-8" fill="none" stroke="#132b63" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

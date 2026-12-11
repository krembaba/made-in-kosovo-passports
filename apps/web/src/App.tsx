import { Navigate, Route, Routes } from 'react-router';
import { ProducerHome } from './pages/producer/ProducerHome.tsx';
import { NewBatch } from './pages/producer/NewBatch.tsx';
import { BatchDetail } from './pages/producer/BatchDetail.tsx';
import { PublicPassportPage } from './pages/public/PublicPassportPage.tsx';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/producer" replace />} />
      {/* Producer side (Dion) */}
      <Route path="/producer" element={<ProducerHome />} />
      <Route path="/producer/new" element={<NewBatch />} />
      <Route path="/producer/passports/:id" element={<BatchDetail />} />
      {/* Public passport page, the QR code target (Shpat) */}
      <Route path="/p/:id" element={<PublicPassportPage />} />
      <Route path="*" element={<p className="page">Not found.</p>} />
    </Routes>
  );
}

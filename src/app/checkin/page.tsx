import React from 'react';
import AuthGuard from '@/components/organisms/auth/AuthGuard';
import StepChat from '@/components/organisms/triage/StepChat';

// Metadata halaman di file server component; aturan fast-refresh tidak relevan.
// eslint-disable-next-line react-refresh/only-export-components
export const metadata = {
  title: 'Cek Gejala',
  description: 'Enam pertanyaan singkat untuk memahami tingkat urgensi dan akses layanan sesuai kebutuhanmu.',
};

export default function CheckinPage() {
  return (
    <AuthGuard>
      <React.Suspense fallback={<p role="status" className="p-10 text-center">Memuat pemeriksaan…</p>}>
        <StepChat />
      </React.Suspense>
    </AuthGuard>
  );
}

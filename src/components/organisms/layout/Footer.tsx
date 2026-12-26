'use client';

import React from 'react';
import Link from 'next/link';
import Logo from '@/components/atoms/brand/Logo';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { PSC_INFO_URL } from '@/lib/urgency';
import { useAuth } from '@/hooks/useAuth';

export default function Footer() {
  const { user } = useAuth();
  return (
    <footer data-global-footer className="mt-auto border-t border-slate-200/80 bg-white">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="grid sm:grid-cols-2 gap-6 md:grid-cols-[1.4fr_1fr_1fr] md:gap-8">
          <div className="sm:col-span-2 md:col-span-1">
            <Logo size="md" />
            <p className="mt-4 max-w-sm text-sm leading-6 text-slate-600">
              Pendamping awal untuk memahami urgensi keluhan dan menentukan langkah berikutnya —
              dengan bahasa yang menenangkan, bukan menakut-nakuti.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-xs font-medium text-brand-700">
              <ShieldCheck className="h-4 w-4" />
              Informasi awal, bukan diagnosis medis
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-brand-700">Jelajahi</p>
            <ul className="mt-3 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center text-sm text-slate-600">
              <li><Link href="/" className="transition hover:text-brand-700">Beranda</Link></li>
              <li><Link href="/#cara-kerja" className="transition hover:text-brand-700">Cara kerja</Link></li>
              <li><Link href={user ? '/checkin' : '/auth?redirect=/checkin'} className="transition hover:text-brand-700">Cek gejala</Link></li>
              <li><Link href={user ? '/diary' : '/auth?redirect=/diary'} className="transition hover:text-brand-700">Catatan harian</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-brand-700">Butuh bantuan?</p>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Untuk kondisi darurat, jangan menunggu hasil aplikasi.
            </p>
            <a
              href={PSC_INFO_URL} target="_blank" rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#193963] px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 sm:w-auto"
            >
              Info layanan 119
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-slate-200/80 pt-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Medivue. Dibuat untuk membantu, bukan menggantikan tenaga medis.</p>
          <Link className="py-3 text-sm text-brand-700 underline underline-offset-4" href="/privasi">Privasi dan ketentuan penggunaan</Link>
        </div>
      </div>
    </footer>
  );
}

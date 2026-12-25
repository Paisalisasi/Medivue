'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, HeartPulse, Plus } from 'lucide-react';
import { getUrgencyMeta, URGENCY_ORDER } from '@/lib/urgency';
import { useRecords, formatDate } from '../dashboard/useRecords';
import ResumeChatLink from '../dashboard/ResumeChatLink';
import { SearchBox, MonthFilter, field, panel } from '../dashboard/RecordList';
import { monthKey, usePage } from '../dashboard/usePage';

export default function HistoryPage() {
  const { sessions, savedLetters, loading, empty, alert, modal, setDetail, openChats, lettersReady } = useRecords();
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('');
  const [month, setMonth] = useState('');
  const [oldest, setOldest] = useState(false);
  const matches = sessions.filter(item =>
    item.symptomName.toLowerCase().includes(search) &&
    (!level || item.urgencyLevel === level) &&
    (!month || monthKey(item.createdAt) === month)
  );
  if (oldest) matches.reverse();
  const { rows, controls, reset } = usePage(matches, 6);

  return (
    <>
      <div className="space-y-5 print:hidden">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">Riwayat cek gejala</h1>
            <p className="mt-2 text-brand-700">Lihat kembali keluhan dan hasil pengecekanmu.</p>
          </div>
          <Link href="/checkin?new=1" className="flex items-center gap-3 rounded-xl bg-[#1b365d] px-6 py-3 text-white hover:bg-brand-700">
            <Plus size={20} />Cek gejala baru
          </Link>
        </header>
        <div className={panel + ' grid gap-3 md:grid-cols-[2fr_1fr_1fr]'}>
          <SearchBox placeholder="Cari keluhan..." onChange={value => { setSearch(value); reset(); }} />
          <select aria-label="Filter urgensi" className={field} onChange={e => { setLevel(e.target.value); reset(); }}>
            <option value="">Semua urgensi</option>
            {URGENCY_ORDER.map(key => <option key={key} value={key}>{getUrgencyMeta(key).label}</option>)}
          </select>
          <MonthFilter dates={sessions.map(item => item.createdAt)} onChange={value => { setMonth(value); reset(); }} />
        </div>
        {alert}
        <section className={panel}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Pemeriksaan ({matches.length})</h2>
            <select aria-label="Urutan pemeriksaan" className={field} onChange={e => { setOldest(e.target.value === 'old'); reset(); }}>
              <option value="new">Terbaru dulu</option><option value="old">Terlama dulu</option>
            </select>
          </div>
          <div className="hidden grid-cols-[2fr_1fr_1.4fr_120px] gap-3 pb-3 text-sm text-brand-700 md:grid">
            <span>Keluhan</span><span>Waktu pemeriksaan</span><span>Hasil awal</span>
          </div>
          {!rows.length && <p className="py-8 text-center">{empty ?? (sessions.length ? 'Tidak ada hasil yang cocok.' : 'Belum ada pemeriksaan.')}</p>}
          {rows.map(item => {
            const meta = getUrgencyMeta(item.urgencyLevel);
            return (
              <article key={item.id} className="grid grid-cols-2 items-center gap-3 border-t border-blue-100 py-4 md:grid-cols-[2fr_1fr_1.4fr_120px]">
                <div className="col-span-2 flex items-center gap-3 md:col-span-1">
                  <span className="rounded-xl bg-blue-50 p-3 text-blue-700"><HeartPulse size={21} /></span>
                  <div className="min-w-0 break-words">
                    <h3 className="font-semibold">{item.symptomName}</h3>
                    {lettersReady && !openChats.includes(item) && (
                      <p className="mt-1 text-sm text-brand-700">{savedLetters.some(letter => letter.sessionId === item.id) ? 'Surat tersedia' : 'Pemeriksaan selesai'}</p>
                    )}
                    {lettersReady && openChats.includes(item) && (
                      <div className="my-1 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-amber-800">Chat belum selesai</span>
                        <ResumeChatLink id={item.id} />
                      </div>
                    )}
                    <p className="text-sm text-brand-700">{[item.duration, item.formData?.severity].filter(Boolean).join(' · ')}</p>
                  </div>
                </div>
                <time className="text-sm">{formatDate(item.createdAt)} <span className="text-brand-700 md:block">{new Date(item.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span></time>
                <span className={meta.pillClass + ' rounded-xl px-2 py-2 text-center text-sm'}>{meta.label}</span>
                <button disabled={loading} aria-haspopup="dialog" onClick={() => setDetail(item)} className="flex min-h-10 items-center gap-2 text-sm font-medium text-blue-700 hover:underline md:justify-end">Lihat detail <ArrowRight size={18} /></button>
              </article>
            );
          })}
          {controls}
        </section>
        <p className="text-sm text-brand-700">Hasil mencerminkan kondisi saat pengecekan dilakukan.</p>
      </div>
      {modal}
    </>
  );
}

'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Check, FileText, Maximize2, Printer } from 'lucide-react';
import DoctorLetterModal from '@/components/organisms/triage/DoctorLetterModal';
import DeleteLetterButton from '@/components/organisms/triage/DeleteLetterButton';
import { useAuth } from '@/hooks/useAuth';
import { getDisplayName } from '@/lib/displayName';
import { formatDate, useRecords } from '../dashboard/useRecords';
import ResumeChatLink from '../dashboard/ResumeChatLink';
import { getUrgencyMeta } from '@/lib/urgency';
import { SearchBox, MonthFilter, field, panel } from '../dashboard/RecordList';
import { monthKey, usePage } from '../dashboard/usePage';

export default function LettersPage() {
  const { user } = useAuth();
  const { savedLetters: letters, openChats, lettersReady, loading, alert, removeLetter } = useRecords();
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('');
  const [oldest, setOldest] = useState(false);
  const [selected, setSelected] = useState('');
  const [full, setFull] = useState(false);
  const preview = useRef<HTMLElement>(null);

  const matches = letters.filter(item =>
    (item.documentId + ' ' + item.patientOverview.mainSymptom).toLowerCase().includes(search) &&
    (!month || monthKey(item.savedAt ?? item.generatedAt) === month)
  );
  if (oldest) matches.reverse();
  const { rows, controls, reset } = usePage(matches, 4);
  const active = rows.find(item => item.documentId === selected) ?? rows[0];

  return (
    <>
      <div className="print:hidden">
        <header className="mb-6 print:hidden">
          <h1 className="text-3xl font-semibold">Ringkasan untuk dokter</h1>
          <p className="mt-2 text-brand-700">Ringkasan keluhanmu, siap dibawa saat konsultasi.</p>
        </header>
        {alert}
        {lettersReady && openChats.length > 0 && (
          <section className={panel + ' mb-5'}>
            <h2 className="text-lg font-semibold">Chat belum selesai</h2>
            <p className="mt-1 mb-2 text-sm text-brand-700">Untuk mendapatkan surat dokter, lanjutkan chat, pilih “Akhiri &amp; Buat Surat Dokter”, lalu “Simpan &amp; Selesai”.</p>
            <div className="divide-y divide-blue-100">
              {openChats.map(chat => (
                <div key={chat.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <p className="min-w-0 break-words font-medium">{chat.symptomName} · {formatDate(chat.createdAt)}</p>
                  <ResumeChatLink id={chat.id} />
                </div>
              ))}
            </div>
          </section>
        )}
        <div className={panel + ' mb-6 grid gap-3 sm:grid-cols-[2fr_1fr] print:hidden'}>
          <SearchBox placeholder="Cari nomor surat atau keluhan..." onChange={value => { setSearch(value); reset(); }} />
          <MonthFilter dates={letters.map(item => item.savedAt ?? item.generatedAt)} onChange={value => { setMonth(value); reset(); }} />
        </div>
        {!active && (loading || lettersReady) && <p className={panel}>{loading ? 'Memuat surat…' : letters.length ? 'Tidak ada surat yang cocok.' : 'Belum ada surat tersimpan.'}</p>}
        {active && (
          <div className="grid gap-6 xl:grid-cols-2 print:block">
            <section className="space-y-3 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-semibold">Dokumen tersimpan ({matches.length})</h2>
                <select aria-label="Urutan surat" className={field} onChange={event => { setOldest(event.target.value === 'old'); reset(); }}>
                  <option value="new">Terbaru</option><option value="old">Terlama</option>
                </select>
              </div>
              {rows.map(item => {
                const current = item === active;
                const meta = getUrgencyMeta(item.patientOverview.urgencyLevel);
                return (
                  <button key={item.documentId} aria-pressed={current} onClick={() => {
                    setSelected(item.documentId);
                    if (window.innerWidth < 1280) preview.current?.scrollIntoView({ block: 'start' });
                  }} className={panel + ' block w-full text-left hover:border-blue-400 aria-pressed:bg-blue-50/40 aria-pressed:ring-2 aria-pressed:ring-blue-600'}>
                    <span className="flex items-center gap-3">
                      <FileText size={44} className="shrink-0 rounded-xl bg-blue-50 p-2.5 text-blue-700" />
                      <span className="min-w-0 break-words">
                        <strong className="block">Ringkasan keluhan {item.patientOverview.mainSymptom}</strong>
                        <span className="text-xs text-brand-700">{item.generatedAt}</span>
                      </span>
                    </span>
                    <span className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className={meta.pillClass + ' rounded-lg px-4 py-1'}>{meta.label}</span>
                      <span className="flex items-center gap-2 text-blue-700">{current ? <><Check size={16} />Sedang dibuka</> : <>Buka surat <ArrowRight size={16} /></>}</span>
                    </span>
                  </button>
                );
              })}
              {controls}
            </section>
            <section ref={preview} className="min-w-0 scroll-mt-5">
              <div className="mb-3 flex min-h-11 items-center justify-between print:hidden">
                <h2 className="text-xl font-semibold">Pratinjau surat</h2>
                <button onClick={() => setFull(true)} className="flex items-center gap-2 text-sm text-blue-700"><Maximize2 size={16} />Buka penuh</button>
              </div>
              <div className={panel + ' bg-white/70 print:border-0 print:p-0'}>
                <article className="space-y-5 rounded-lg border border-blue-100 bg-white p-5 text-sm leading-6 break-words print:border-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Image src="/logo.svg" width={108} height={32} alt="Medivue" />
                    <span className="break-all text-xs text-brand-700">{active.documentId}<br />{active.generatedAt}</span>
                  </div>
                  <h3 className="border-b border-blue-100 pb-3 text-base font-semibold uppercase">Ringkasan keluhan pasien</h3>
                  <dl className="grid grid-cols-2 gap-4">
                    {[
                      ['Nama pasien', getDisplayName(user)],
                      ['Keluhan utama', active.patientOverview.mainSymptom],
                      ['Durasi keluhan', active.patientOverview.duration],
                      ['Tingkat keluhan', active.patientOverview.severity],
                    ].map(([label, value]) => <div key={label}><dt className="text-xs text-brand-700">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
                  </dl>
                  <p>{active.clinicalSummary}</p>
                  <p className="font-semibold">{active.patientOverview.urgencyLabel}</p>
                </article>
                <button onClick={() => window.print()} className="mt-5 flex w-full items-center justify-center gap-3 rounded-xl bg-[#1b365d] py-3 text-white hover:bg-brand-700 print:hidden"><Printer size={18} />Cetak / Simpan PDF</button>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
                  <DeleteLetterButton key={active.documentId} letter={active} onDelete={removeLetter} />
                  <Link href="/history" className="flex items-center gap-2 text-sm text-blue-700">Lihat riwayat cek gejala <ArrowRight size={16} /></Link>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
      {active && (
        <div className={full ? 'contents' : 'hidden print:contents'}>
          <DoctorLetterModal key={active.documentId} letter={active} onClose={() => setFull(false)} onDelete={async letter => {
            await removeLetter(letter);
            setFull(false);
          }} />
        </div>
      )}
    </>
  );
}

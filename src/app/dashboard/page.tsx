'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import BreathingModal from '@/components/organisms/calm/BreathingModal';
import DoctorLetterModal from '@/components/organisms/triage/DoctorLetterModal';
import { getUrgencyMeta } from '@/lib/urgency';
import { getDisplayName } from '@/lib/displayName';
import type { DoctorLetterData } from '@/types/letter';
import Image from 'next/image';
import { ArrowRight, ChevronRight, FileText, HeartPulse, NotebookPen, Wind } from 'lucide-react';
import { formatDate, useRecords } from './useRecords';
import ResumeChatLink from './ResumeChatLink';

const outline = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-[#1767cd] px-4 font-medium text-[#105ab8] hover:bg-blue-50';
const action = 'inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#105ab8] hover:underline';
const iconBox = 'grid size-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700';
const shortcut = 'group flex items-center gap-3 rounded-2xl border border-blue-100 bg-white p-4 text-left transition-colors hover:border-brand-300 focus-visible:outline-2 focus-visible:outline-blue-600 xl:gap-4 xl:p-5';
const shortcutArrow = 'shrink-0 text-brand-600 motion-safe:transition-transform group-hover:translate-x-1';

export default function DashboardPage() {
  const { user } = useAuth();
  const { sessions, savedLetters, loading, empty, alert, modal, setDetail, openChats, lettersReady, removeLetter } = useRecords();
  const [selectedLetter, setSelectedLetter] = useState<DoctorLetterData | null>(null);
  const [showBreathingModal, setShowBreathingModal] = useState(false);
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Pagi' : hour < 15 ? 'Siang' : hour < 18 ? 'Sore' : 'Malam';
  const displayName = getDisplayName(user, 'kamu');

  return (
    <>
      <div className="print:hidden">
        <header className="mb-4 text-black">
          <h1 className="text-2xl font-semibold break-words sm:text-[32px] sm:leading-12">Selamat {greeting.toLowerCase()}, {displayName.split(/\s+/)[0]}!</h1>
          <p className="mt-1">Bagaimana kondisimu hari ini?</p>
        </header>
        <div className="grid gap-4 md:grid-cols-[1.9fr_minmax(288px,1fr)] xl:gap-5">
          <section className="relative flex flex-col justify-center overflow-hidden rounded-2xl bg-linear-to-br from-[#ecf7fb] to-[#cce5f7] p-5 text-black sm:px-9">
            <Image src="/dashboard-medivue.png" alt="" width={310} height={310} priority className="absolute right-1 top-0 h-full w-[39%] -scale-x-100 object-contain" />
            <div className="relative w-[64%]">
              <h2 className="max-w-[390px] text-xl leading-snug font-semibold sm:text-[clamp(24px,2.3vw,32px)]">Mulai dari yang kamu rasakan.</h2>
              <p className="mt-1 max-w-[395px] text-sm sm:text-base">Jawab 6 pertanyaan singkat untuk memahami keluhan dan langkah selanjutnya.</p>
              <Link href="/checkin?new=1" className="mt-6 inline-flex min-h-11 w-full max-w-[268px] items-center justify-center rounded-xl bg-[#1b365d] text-sm font-semibold text-white hover:bg-brand-700 sm:text-base">Mulai cek gejala</Link>
            </div>
          </section>
          <section aria-label="Aktivitas harian" className="grid auto-rows-fr gap-3 sm:grid-cols-2 md:grid-cols-1 xl:gap-4">
            <Link href="/diary" className={shortcut}>
              <span className={iconBox}><NotebookPen aria-hidden="true" /></span>
              <span className="flex-1">
                <span className="block font-semibold xl:text-lg">Tulis catatan</span>
                <span className="mt-1 block text-sm text-slate-600">Catat keluhan dan perasaanmu hari ini.</span>
              </span>
              <ChevronRight aria-hidden="true" size={19} className={shortcutArrow} />
            </Link>
            <button onClick={() => setShowBreathingModal(true)} aria-haspopup="dialog" className={shortcut}>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-700"><Wind aria-hidden="true" /></span>
              <span className="flex-1">
                <span className="block font-semibold xl:text-lg">Latihan pernapasan</span>
                <span className="mt-1 block text-sm text-slate-600">Ikuti panduan napas pelan-pelan.</span>
              </span>
              <ChevronRight aria-hidden="true" size={19} className={shortcutArrow} />
            </button>
          </section>
        </div>
        {alert}
        {lettersReady && openChats[0] && (
          <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
            <div className="min-w-0">
              <h2 className="font-semibold text-amber-950">Chat belum selesai</h2>
              <p className="mt-1 break-words text-sm">{openChats[0].symptomName} · {formatDate(openChats[0].createdAt)}</p>
            </div>
            <ResumeChatLink id={openChats[0].id} />
          </section>
        )}
        <section id="riwayat" className="mt-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-black sm:text-2xl">Riwayat cek gejala</h2>
            <Link className={action} href="/history">Lihat riwayat <ArrowRight size={20} /></Link>
          </div>
          <div className="divide-y divide-blue-100 rounded-xl bg-white px-4 sm:px-7">
            {!sessions.length && <p className="py-7 text-brand-700">{empty ?? 'Hasil cek gejala pertamamu akan muncul di sini.'}</p>}
            {(sessions.slice(0, 3)).map(session => {
              const meta = getUrgencyMeta(session.urgencyLevel);
              return (
                <article key={session.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className={iconBox}><HeartPulse /></span>
                    <div className="w-[calc(100%-4rem)] break-words md:min-w-0 md:flex-1">
                      <h3 className="font-semibold">{session.symptomName}</h3>
                      {lettersReady && openChats[0] !== session && openChats.includes(session) && (
                        <div className="my-1 flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-amber-800">Chat belum selesai</span>
                          <ResumeChatLink id={session.id} />
                        </div>
                      )}
                      <p className="text-sm text-brand-700">{formatDate(session.createdAt)}{session.duration && ' · ' + session.duration}</p>
                    </div>
                    <span className={meta.pillClass + ' rounded-xl px-3 py-2 text-center text-xs font-medium sm:min-w-46 sm:text-sm'}>{meta.label}</span>
                    <button className={action + ' ml-auto xl:ml-24'} disabled={loading} aria-haspopup="dialog" onClick={() => setDetail(session)}>
                      Lihat detail <ArrowRight size={20} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
        <section id="surat" className="mt-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-black sm:text-2xl">Surat dokter tersimpan</h2>
            <Link className={action} href="/letters">Lihat surat <ArrowRight size={20} /></Link>
          </div>
          {!savedLetters.length && <p className="rounded-xl bg-white p-7 text-brand-700">{empty ?? 'Belum ada ringkasan keluhan yang disimpan.'}</p>}
          <div className="grid gap-4 md:grid-cols-2 2xl:gap-20">
            {(savedLetters.slice(0, 2)).map(letter => (
              <article key={letter.documentId} className="flex flex-wrap items-center gap-4 rounded-2xl border border-blue-100 bg-white p-5">
                <span className={iconBox}><FileText /></span>
                <div className="min-w-[130px] flex-1 text-sm break-words">
                  <h3 className="font-semibold">Ringkasan keluhan {letter.patientOverview.mainSymptom}</h3>
                  <p className="mt-1 text-brand-700">{formatDate(letter.generatedAt)}</p>
                  <p className="text-brand-700">Tersimpan di akunmu</p>
                </div>
                <button className={outline + ' text-sm'} onClick={() => setSelectedLetter(letter)}>Buka surat</button>
              </article>
            ))}
          </div>
        </section>
      </div>
      {modal}
      {selectedLetter && (
        <DoctorLetterModal letter={selectedLetter} onClose={() => setSelectedLetter(null)} onDelete={async letter => {
          await removeLetter(letter);
          setSelectedLetter(null);
        }} />
      )}
      {showBreathingModal && (
        <BreathingModal onClose={() => setShowBreathingModal(false)} />
      )}
    </>
  );
}

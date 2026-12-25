'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, FileText, Trash2, X } from 'lucide-react';
import DoctorLetterModal from '@/components/organisms/triage/DoctorLetterModal';
import DoctorSummaryModal from '@/components/organisms/triage/DoctorSummaryModal';
import { createDoctorLetter } from '@/lib/doctorLetter';
import { deleteHealthSession } from '@/lib/supabase/records';
import { getUrgencyMeta } from '@/lib/urgency';
import type { SessionHistoryItem } from '@/types/session';
import type { DoctorLetterData } from '@/types/letter';
import ResumeChatLink from './ResumeChatLink';

interface Props {
  lettersReady: boolean;
  session: SessionHistoryItem;
  userId: string;
  date: string;
  letters: DoctorLetterData[];
  onSaved: (letter: DoctorLetterData) => void;
  onDeleteLetter: (letter: DoctorLetterData) => Promise<void>;
  onClose: () => void;
  onDeleted: () => void;
}

export default function SessionDetail({ session, userId, date, letters, lettersReady, onSaved, onDeleteLetter, onClose, onDeleted }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [summary, setSummary] = useState(false);
  const [letter, setLetter] = useState<DoctorLetterData | null>(null);
  const [confirmation, setConfirmation] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const meta = getUrgencyMeta(session.urgencyLevel);
  const steps = session.result?.nextSteps;
  const warnings = session.result?.dangerSignsToWatch;

  useEffect(() => {
    const card = dialog.current;
    if (!card) return;
    card.showModal();
    return () => card.close();
  }, [letter, summary]);

  function prepareLetter() {
    const draft = createDoctorLetter({
      messages: [],
      triageContext: {
        ...session.formData,
        mainSymptom: session.symptomName,
        duration: session.duration,
        urgencyLevel: session.urgencyLevel,
        doctorSummary: session.doctorSummary,
        dangerSignsToWatch: warnings,
      },
    });
    setLetter({ ...draft, sessionId: session.id });
  }

  async function remove() {
    setDeleting(true);
    setFailed(false);
    try {
      await deleteHealthSession(userId, session.id);
      onDeleted();
    } catch {
      setFailed(true);
      setDeleting(false);
    }
  }

  if (letter) {
    return (
      <DoctorLetterModal
        letter={letter}
        healthSession={session}
        onClose={() => setLetter(null)}
        onFinish={letters.length ? undefined : () => onSaved(letter)}
        onDelete={letters.length ? onDeleteLetter : undefined}
      />
    );
  }
  if (summary && session.doctorSummary) {
    return <DoctorSummaryModal doctorSummary={session.doctorSummary} urgencyLabel={meta.label} onClose={() => setSummary(false)} />;
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="detail-title"
      onCancel={event => {
        event.preventDefault();
        if (deleting) return;
        if (confirmation) setConfirmation(false);
        else onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(560px,92vw)] overflow-y-auto overscroll-contain rounded-3xl bg-white text-[#1b365d] shadow-2xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm"
    >
      <header className="flex items-start justify-between gap-3 border-b border-blue-100 bg-brand-50 p-5 sm:p-7">
        <div className="min-w-0">
          <p className="text-sm text-brand-700">Detail cek gejala · {date}</p>
          <h2 id="detail-title" className="mt-1 text-2xl font-semibold break-words">{session.symptomName}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span className={meta.pillClass + ' rounded-lg px-3 py-1 font-medium ring-1'}>{meta.label}</span>
            {session.duration && <span>{session.duration}</span>}
            {session.formData?.severity && <span className="capitalize">{session.formData.severity}</span>}
          </div>
        </div>
        <button disabled={deleting} onClick={onClose} aria-label="Tutup detail" className="rounded-full bg-white p-2 hover:bg-blue-100"><X size={20} /></button>
      </header>
      {confirmation ? (
        <div className="space-y-4 p-6">
          <h3 className="text-lg font-semibold">Hapus riwayat ini?</h3>
          <p>Hasil cek gejala ini akan dihapus permanen. Surat yang sudah disimpan tetap ada di akunmu.</p>
          {failed && <p role="alert" className="text-danger-strong">Riwayat belum bisa dihapus. Cek sinkronisasi data dan penyimpanan surat, lalu coba lagi.</p>}
          <div className="flex justify-end gap-3">
            <button disabled={deleting} onClick={() => setConfirmation(false)} className="rounded-xl border border-brand-200 px-5 py-3">Batal</button>
            <button disabled={deleting} onClick={remove} className="rounded-xl bg-red-700 px-5 py-3 text-white hover:bg-red-800">{deleting ? 'Menghapus…' : 'Ya, hapus'}</button>
          </div>
        </div>
      ) : (
        <>
          <div className="space-y-5 p-5 text-sm leading-6 break-words sm:p-7">
            <section>
              <h3 className="mb-1 text-base font-semibold">Hasil pemeriksaan</h3>
              <p>{session.reasoning || session.doctorSummary?.summary || 'Penjelasan belum tersedia.'}</p>
            </section>
            {!!steps?.length && (
              <section>
                <h3 className="mb-1 text-base font-semibold">Langkah selanjutnya</h3>
                <ul className="list-disc pl-5">{steps.map((step, index) => <li key={index}>{step}</li>)}</ul>
              </section>
            )}
            {!!warnings?.length && (
              <section className="rounded-xl bg-warning-soft p-4 text-warning-strong">
                <h3 className="font-semibold">Tanda bahaya yang perlu diperhatikan</h3>
                <ul className="list-disc pl-5">{warnings.map((item, index) => <li key={index}>{item}</li>)}</ul>
              </section>
            )}
            <section className="space-y-2 rounded-2xl border border-blue-100 p-4">
              <h3 className="flex items-center gap-2 text-base font-semibold"><FileText size={19} />Surat untuk dokter</h3>
              {letters.map(item => (
                <button key={item.documentId} onClick={() => setLetter(item)} className="flex w-full flex-wrap items-center justify-between gap-2 py-2 text-left">
                  <span className="break-all">{item.documentId}</span>
                  <span className="inline-flex items-center gap-2 font-medium text-blue-700">Buka surat <ArrowRight size={16} /></span>
                </button>
              ))}
              {!lettersReady && <p>Status surat belum bisa dimuat. Coba sinkronkan kembali dari riwayat.</p>}
              {lettersReady && !letters.length && session.chatClosed && <p>Surat dokter sudah dihapus.</p>}
              {lettersReady && !letters.length && !session.chatClosed && session.chat && (
                <>
                  <p>Chat belum selesai. Akhiri chat dan pilih “Simpan &amp; Selesai” untuk mendapatkan surat dokter.</p>
                  <ResumeChatLink id={session.id} />
                </>
              )}
              {lettersReady && !letters.length && !session.chatClosed && !session.chat && (
                <>
                  <p>Belum ada surat yang terhubung. Buat ringkasan dari hasil cek ini untuk dibawa saat konsultasi.</p>
                  <button onClick={prepareLetter} className="mt-1 w-full rounded-xl bg-[#1b365d] py-3 font-semibold text-white hover:bg-brand-700">Buat surat</button>
                </>
              )}
            </section>
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-100 px-5 py-3 text-sm font-medium sm:px-7">
            <button className="inline-flex items-center gap-2 py-3 text-red-700 hover:underline" onClick={() => { setFailed(false); setConfirmation(true); }}>
              <Trash2 size={17} />Hapus riwayat
            </button>
            {session.doctorSummary && <button className="py-3 text-blue-700 hover:underline" onClick={() => setSummary(true)}>Lihat ringkasan</button>}
          </footer>
        </>
      )}
    </dialog>
  );
}

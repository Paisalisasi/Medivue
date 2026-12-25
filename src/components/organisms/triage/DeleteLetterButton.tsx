'use client';

import { useId, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { DoctorLetterData } from '@/types/letter';

interface Props {
  letter: DoctorLetterData;
  onDelete: (letter: DoctorLetterData) => Promise<void>;
}

export default function DeleteLetterButton({ letter, onDelete }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirmDelete() {
    if (deleting) return;
    setDeleting(true);
    setFailed(false);
    try {
      await onDelete(letter);
      dialog.current?.close();
    } catch {
      setFailed(true);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => {
        setFailed(false);
        dialog.current?.showModal();
      }} className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-red-700 hover:bg-red-50 print:hidden">
        <Trash2 size={16} /> Hapus surat
      </button>
      <dialog ref={dialog} aria-labelledby={title} onCancel={event => { if (deleting) event.preventDefault(); }}
        className="m-auto w-[min(440px,92vw)] space-y-4 rounded-3xl bg-white p-6 text-left text-[#1b365d] shadow-xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm print:hidden">
        <h2 id={title} className="text-xl font-semibold">Hapus surat dokter ini?</h2>
        <div className="rounded-xl bg-brand-50 p-4 break-words">
          <p className="font-semibold">Ringkasan keluhan {letter.patientOverview.mainSymptom}</p>
          <p className="mt-1 text-sm text-brand-700">{letter.documentId}</p>
        </div>
        <p className="text-sm leading-6">Surat ini akan dihapus permanen. Riwayat cek gejala tetap tersimpan.</p>
        {failed && <p role="alert" className="text-sm text-danger-strong">Surat belum berhasil dihapus. Coba lagi.</p>}
        <div className="flex justify-end gap-3">
          <button type="button" disabled={deleting} onClick={() => dialog.current?.close()}
            className="rounded-xl border border-brand-200 px-5 py-3">Batal</button>
          <button type="button" disabled={deleting} onClick={confirmDelete}
            className="rounded-xl bg-red-700 px-5 py-3 text-white hover:bg-red-800 disabled:opacity-60">
            {deleting ? 'Menghapus…' : 'Ya, hapus'}
          </button>
        </div>
      </dialog>
    </>
  );
}

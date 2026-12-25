'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Printer, 
  Copy, 
  Check, 
  X, 
  Stethoscope, 
  AlertTriangle, 
  HelpCircle, 
  CheckCircle2, 
  FileText,
  LayoutDashboard,
  MessageSquare
} from 'lucide-react';
import type { DoctorLetterData } from '@/types/letter';
import type { SessionHistoryItem } from '@/types/session';
import Logo from '@/components/atoms/brand/Logo';
import { saveDoctorLetter } from '@/lib/supabase/records';
import { useAuth } from '@/hooks/useAuth';
import { Skeleton } from '@/components/atoms/Skeleton';
import { useFeedback } from '@/contexts/FeedbackContext';
import DeleteLetterButton from './DeleteLetterButton';

interface Props {
  letter: DoctorLetterData;
  onClose: () => void;
  onFinish?: () => void;
  onDelete?: (letter: DoctorLetterData) => Promise<void>;
  fromChat?: boolean;
  basicLetter?: boolean;
  healthSession?: SessionHistoryItem;
}

export default function DoctorLetterModal({ letter, onClose, onFinish, onDelete, healthSession, fromChat, basicLetter }: Props) {
  const router = useRouter();
  const notify = useFeedback();
  const { user } = useAuth();
  const [saveError, setSaveError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const getUrgencyBadge = (urgency: string) => {
    switch (urgency) {
      case 'darurat':
        return 'bg-danger text-white border-danger-strong';
      case 'segera':
        return 'bg-warning text-white border-warning-strong';
      case 'terjadwal':
        return 'bg-brand-500 text-white border-brand-700';
      case 'pantau_di_rumah':
      default:
        return 'bg-success text-white border-success-strong';
    }
  };

  const fullTextToCopy = `=====================================================
LEMBAR CATATAN KELUHAN PASIEN & PENGANTAR KONSULTASI MEDIS
Dihasilkan oleh: Medivue AI Health Companion
=====================================================

No. Dokumen : ${letter.documentId}
Tanggal     : ${letter.generatedAt}
Kategori    : ${letter.patientOverview.urgencyLabel}

A. DATA ANAMNESIS AWAL:
- Keluhan Utama    : ${letter.patientOverview.mainSymptom}
- Durasi Gejala    : ${letter.patientOverview.duration}
- Tingkat Gangguan : ${letter.patientOverview.severity}
- Gejala Penyerta  : ${letter.patientOverview.accompanyingSymptoms.join(', ') || 'Tidak dilaporkan'}

B. IKHTISAR KLINIS UNTUK DOKTER:
${letter.clinicalSummary}

C. POIN PENTING DARI PERCAKAPAN PASIEN:
${letter.chatInsights.map((pt, i) => `${i + 1}. ${pt}`).join('\n')}

D. TINDAKAN MANDIRI YANG SUDAH DILAKUKAN DI RUMAH:
${letter.homeCareTried.map((hc) => `- ${hc}`).join('\n')}

E. TANDA BAHAYA (RED FLAGS) YANG PERLU DIOBSERVASI:
${letter.dangerSignsToWatch.map((ds) => `! ${ds}`).join('\n')}

F. USULAN PERTANYAAN UNTUK KONSULTASI:
${letter.suggestedQuestionsForDoctor.map((q, i) => `${i + 1}. ${q}`).join('\n')}

Catatan:
${letter.doctorNoteClosing}
=====================================================`;

  const handleCopy = async () => {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(fullTextToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopyFailed(true);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSaveAndDashboard = async () => {
    if (!user || isSaving) return;
    if (!onFinish) { onClose(); return; }
    setIsSaving(true);
    setSaveError(false);
    try {
      await saveDoctorLetter(user.id, letter, healthSession);
      notify('Surat dokter berhasil disimpan ke akunmu.', '/dashboard');
      onFinish();
      onClose();
      if (!fromChat) router.push('/dashboard');
    } catch {
      setSaveError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6 backdrop-blur-sm overflow-y-auto print:p-0 print:bg-white print:static print:inset-auto">
      <div className="relative w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] print:max-h-none print:shadow-none print:border-none">
        
        {/* Modal Top Bar (Hidden saat di-print) */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3 sm:px-6 print:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white shadow-xs">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800">
                Ringkasan untuk dokter
              </h2>
              <p className="text-[11px] text-slate-500">
                {basicLetter ? 'Ringkasan AI belum tersedia. Periksa jawaban dan pesan asli sebelum menyimpan.' : onFinish ? 'Surat siap. Pilih Simpan & Selesai untuk menyimpannya.' : 'Ringkasan keluhan untuk dibawa ke klinik atau faskes.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
              title="Cetak atau Simpan sebagai PDF"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Cetak / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition"
              title="Tutup Modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Isi Surat Medis (Print-Ready) */}
        <div className="flex-1 overflow-y-auto p-4 [overflow-wrap:anywhere] sm:p-8 space-y-6 text-slate-800 bg-white print:p-0">
          
          {/* KOP SURAT MEDIS RESMI */}
          <div className="border-b-2 border-slate-800 pb-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <Logo size="md" />
                <div>
                  <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                    LEMBAR CATATAN KELUHAN PASIEN
                  </h1>
                  <p className="text-[11px] text-slate-500">
                    Bahan Bacaan & Anamnesis Awal untuk Dokter Pemeriksa di Faskes
                  </p>
                </div>
              </div>

              <div className="text-left text-[11px] text-slate-600 space-y-0.5 sm:text-right">
                <p className="break-all font-mono text-xs font-bold text-slate-800">
                  ID: {letter.documentId}
                </p>
                <p>{letter.generatedAt}</p>
                <span className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${getUrgencyBadge(letter.patientOverview.urgencyLevel)}`}>
                  {letter.patientOverview.urgencyLabel}
                </span>
              </div>
            </div>
          </div>

          {/* TABEL DATA ANAMNESIS AWAL */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Keluhan Utama:
              </span>
              <span className="font-bold text-slate-900 text-sm">
                {letter.patientOverview.mainSymptom}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Durasi Gejala:
              </span>
              <span className="font-semibold text-slate-800">
                {letter.patientOverview.duration}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Derajat Gangguan:
              </span>
              <span className="font-semibold text-slate-800 capitalize">
                {letter.patientOverview.severity}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Gejala Tambahan:
              </span>
              <span className="font-semibold text-slate-800">
                {letter.patientOverview.accompanyingSymptoms.join(', ') || 'Tidak dilaporkan'}
              </span>
            </div>
          </div>

          {/* BAGIAN I: IKHTISAR KLINIS NARATIF */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-brand-700 uppercase tracking-wider border-b border-brand-100 pb-1">
              <Stethoscope className="h-4 w-4 text-brand-600" />
              <span>I. Ikhtisar Klinis Pasien (Clinical Summary)</span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-700 bg-surface/30 p-3.5 rounded-xl border border-brand-100/60 text-left">
              {letter.clinicalSummary}
            </p>
          </div>

          {/* BAGIAN II: POIN KUNCI PERCAKAPAN PASIEN */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider border-b border-slate-100 pb-1">
              <MessageSquare className="h-4 w-4 text-slate-500" />
              <span>II. Poin Catatan dari Diskusi Pasien & Keluhan Spesifik</span>
            </div>
            <ul className="space-y-1.5 pl-2 text-xs sm:text-sm text-slate-700">
              {letter.chatInsights.map((insight, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-bold text-brand-600 shrink-0">•</span>
                  <span>{insight}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* DUA KOLOM: TINDAKAN MANDIRI & TANDA BAHAYA */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Tindakan Mandiri */}
            <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-brand-900 uppercase">
                <CheckCircle2 className="h-4 w-4 text-success" />
                <span>Upaya Mandiri di Rumah</span>
              </div>
              <ul className="text-xs text-brand-950 space-y-1">
                {letter.homeCareTried.map((care, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-brand-500">✓</span>
                    <span>{care}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Tanda Bahaya Yang Diamati */}
            <div className="rounded-xl border border-warning-line bg-warning-soft/40 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-warning-strong uppercase">
                <AlertTriangle className="h-4 w-4 text-warning" />
                <span>Tanda Bahaya yang Perlu Diwaspadai</span>
              </div>
              <ul className="text-xs text-warning-strong space-y-1">
                {letter.dangerSignsToWatch.map((danger, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-warning font-bold">!</span>
                    <span>{danger}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* BAGIAN III: REKOMENDASI PERTANYAAN PASIEN KE DOKTER */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-brand-900 uppercase tracking-wider border-b border-brand-100 pb-1">
              <HelpCircle className="h-4 w-4 text-brand-600" />
              <span>III. Pertanyaan Terarah Pasien untuk Konsultasi Tatap Muka</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Pertanyaan ini disiapkan sistem agar komunikasi pasien dan dokter di ruang periksa menjadi lebih efisien dan terfokus:
            </p>
            <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm text-slate-800 font-medium">
              {letter.suggestedQuestionsForDoctor.map((q, idx) => (
                <li key={idx} className="leading-snug">{q}</li>
              ))}
            </ol>
          </div>

          {/* FOOTER KOP & CATATAN PENUTUP */}
          <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
            <p className="max-w-md italic leading-tight">
              {letter.doctorNoteClosing}
            </p>
            <div className="text-right">
              <span className="font-semibold text-slate-600 block">Sistem Medivue Triase Medis</span>
              <span>Belum diverifikasi dokter</span>
            </div>
          </div>
        </div>

        {/* Modal Bottom Controls (Hidden saat di-print) */}
        {saveError && (
          <p role="alert" className="border-t border-danger-line bg-danger-soft px-6 py-3 text-sm text-danger-strong print:hidden">
            Surat belum tersimpan. Coba simpan lagi atau pilih Cetak / PDF untuk menyimpan salinan.
          </p>
        )}
        <div className="border-t border-slate-100 bg-slate-50 px-6 py-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          {onDelete && <DeleteLetterButton letter={letter} onDelete={onDelete} />}
          {fromChat && (
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition shadow-2xs"
            >
              <MessageSquare className="h-3.5 w-3.5 text-slate-500" />
              <span>Lanjut Obrolan Chat</span>
            </button>
          )}

          {copyFailed && <p role="alert" className="text-sm text-red-700">Gagal menyalin. Izinkan akses papan klip atau salin teks secara manual.</p>}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-xl border border-brand-300 bg-surface px-4 py-2 text-xs font-bold text-brand-700 hover:bg-surface transition"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Tersalin' : 'Salin teks'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAndDashboard}
              disabled={isSaving || !user}
              aria-busy={isSaving}
              className="flex items-center gap-1.5 rounded-xl bg-brand-500 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-brand-700 transition"
            >
              {isSaving ? <Skeleton className="h-2.5 w-6" /> : <LayoutDashboard className="h-4 w-4" />}
              <span>{isSaving ? 'Menyimpan…' : onFinish ? 'Simpan & Selesai' : 'Selesai'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

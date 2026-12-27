'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRecords } from '@/app/dashboard/useRecords';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  HeartPulse,
  LoaderCircle,
  Pencil,
  Plus,
} from 'lucide-react';
import AnxietySlider from '@/components/molecules/triage/AnxietySlider';
import FAB from '@/components/organisms/ui/FAB';
import styles from './Checkin.module.css';
import InteractiveAiChat from './InteractiveAiChat';
import { clearPendingChat, readPendingChat, clearCheckinDraft, clearCheckinProgress, readCheckinDraft, readProfileCache, readTriageSession, readSessions, saveCheckinDraft, saveSessions, saveTriageSession } from '@/lib/storage';
import type { SymptomPayload, TriageResult } from '@/types/triage';
import type { SessionHistoryItem } from '@/types/session';
import type { UserProfile } from '@/types/user';
import { INVALID_INTAKE } from '@/lib/gemini/guard';
import { BPJS_OPTIONS } from '@/lib/bpjs';
import { saveHealthSession } from '@/lib/supabase/records';
import { authenticatedFetch, SessionExpiredError } from '@/lib/supabase/authenticatedFetch';

type Stage = 'questions' | 'review';

const TOTAL_STEPS = 6;
const NO_ACCOMPANYING = 'Tidak ada keluhan lain';

const INITIAL_FORM: SymptomPayload = {
  mainSymptom: '',
  duration: '',
  accompanyingSymptoms: [],
};

const STEP_META = [
  {
    title: 'Gejala utama', helper: 'Mulai dari yang paling terasa',
    question: 'Apa yang paling kamu rasakan sekarang?',
    hint: 'Tulis keluhanmu dengan bahasamu sendiri atau pilih salah satu gejala di bawah.',
  },
  {
    title: 'Durasi', helper: 'Sejak kapan gejalanya terasa?',
    question: 'Sudah berapa lama gejala ini berlangsung?',
    hint: 'Pilih perkiraan yang paling mendekati.',
  },
  {
    title: 'Keparahan', helper: 'Dampaknya pada aktivitasmu',
    question: 'Seberapa besar gejala mengganggu aktivitasmu?',
    hint: 'Pilih yang paling sesuai dengan kondisimu saat ini.',
  },
  {
    title: 'Gejala penyerta', helper: 'Boleh pilih lebih dari satu',
    question: 'Ada gejala lain yang menyertai?',
    hint: 'Pilih semua yang kamu rasakan. Kamu juga bisa menambahkan gejala sendiri.',
  },
  {
    title: 'Tingkat kecemasan', helper: 'Perasaanmu saat ini',
    question: 'Seberapa cemas kamu tentang kondisi ini?',
    hint: 'Pilih satu tingkat yang paling menggambarkan perasaanmu sekarang.',
  },
  {
    title: 'Informasi BPJS', helper: 'Penggunaan BPJS Kesehatan',
    question: 'Apakah kamu menggunakan BPJS Kesehatan?',
    hint: 'Jawabanmu membantu kami menyesuaikan informasi akses layanan kesehatan.',
  },
];

const SYMPTOM_CHIPS = [
  'Sakit kepala',
  'Demam',
  'Batuk & pilek',
  'Nyeri perut',
  'Pusing',
  'Sesak napas',
  'Nyeri dada tertekan',
  'Mual & muntah',
];

const DURATION_OPTIONS = [
  'Baru beberapa jam',
  '1 – 2 hari',
  '3 – 5 hari',
  '6 – 7 hari',
  'Lebih dari 1 minggu',
];

const SEVERITY_OPTIONS: {
  value: NonNullable<SymptomPayload['severity']>;
  label: string;
  description: string;
}[] = [
  {
    value: 'ringan',
    label: 'Ringan',
    description: 'Masih bisa beraktivitas seperti biasa.',
  },
  {
    value: 'sedang',
    label: 'Sedang',
    description: 'Cukup mengganggu, butuh istirahat sesekali.',
  },
  {
    value: 'berat',
    label: 'Berat',
    description: 'Sangat mengganggu, sulit beraktivitas.',
  },
];

const ACCOMPANYING_OPTIONS = [
  NO_ACCOMPANYING,
  'Badan lemas',
  'Nafsu makan turun',
  'Nyeri otot / pegal',
  'Sulit tidur',
  'Mual',
  'Demam',
];

const ANXIETY_LABELS = ['Sangat tenang', 'Sedikit khawatir', 'Cukup cemas', 'Cemas tinggi', 'Sangat panik'];

// AuthGuard mounts this form once the browser has resolved the signed-in user.
function readInitialCheckin(userId: string, startNew: boolean) {
  const initial = { stage: 'questions' as Stage, stepIndex: 0, formData: INITIAL_FORM, result: null as TriageResult | null, sessionId: '', createdAt: '' };
  if (typeof window === 'undefined' || startNew) return initial;
  const session = readTriageSession(userId);
  if (session) {
    return { ...initial, formData: { ...INITIAL_FORM, ...(session.formData as SymptomPayload) }, result: session.result as TriageResult, sessionId: session.id ?? crypto.randomUUID(), createdAt: session.createdAt ?? new Date().toISOString(), resumeId: session.id };
  }
  const draft = readCheckinDraft(userId);
  if (!draft) return initial;
  const formData = { ...INITIAL_FORM, ...(draft.formData as SymptomPayload) };
  if (typeof formData.mainSymptom !== 'string' || (draft.stage === 'intro' && !formData.mainSymptom.trim())) return initial;
  const needsBpjsAnswer = draft.stage === 'review' && !formData.bpjsPreference;
  const stage: Stage = draft.stage === 'review' && !needsBpjsAnswer ? 'review' : 'questions';
  return { ...initial, formData, stage, stepIndex: needsBpjsAnswer ? TOTAL_STEPS - 1 : draft.stepIndex };
}

function ResumeChat({ id, onReset }: { id: string; onReset: () => void }) {
  const { user } = useAuth();
  const { loading, alert, openChats, lettersReady, savedLetters } = useRecords();
  const session = openChats.find(item => item.id === id);
  if (loading) return <p role="status" className="p-10 text-center">Memuat percakapan…</p>;
  if (!lettersReady || !session?.formData || !session.result) {
    const completed = savedLetters.some(item => item.sessionId === id);
    return (
      <div className="mx-auto max-w-lg space-y-4 p-8 text-center">
        {alert}
        <p>{completed ? 'Chat sudah selesai dan suratmu sudah tersimpan.' : 'Percakapan ini belum bisa dibuka.'}</p>
        <Link className="font-semibold text-blue-700" href={completed ? '/letters' : '/history'}>
          {completed ? 'Lihat surat dokter' : 'Kembali ke riwayat'}
        </Link>
      </div>
    );
  }
  if (session.localConflict && user) {
    return (
      <section className="mx-auto max-w-xl space-y-4 px-5 py-10">
        <h1 className="text-xl font-semibold">Ada dua versi percakapan</h1>
        <p>Chat di akun berbeda dari salinan di perangkat ini. Salin pesan yang ingin kamu simpan sebelum memilih versi akun.</p>
        {[session.localConflict, session.chat ?? []].map((list, index) => (
          <details key={index} className="rounded-xl border p-4">
            <summary className="cursor-pointer font-semibold">{index ? 'Versi akun' : 'Versi perangkat'}</summary>
            {list.map(m => <p className="mt-3 whitespace-pre-wrap break-words" key={m.id}><strong>{m.role === 'user' ? 'Kamu' : 'Medivue'} · </strong>{m.content}</p>)}
          </details>
        ))}
        <button className="rounded-xl bg-[#1b365d] px-4 py-3 text-white" onClick={() => {
          if (!window.confirm('Hapus versi perangkat dan gunakan chat di akun?')) return;
          const latest = readPendingChat(user.id, id);
          if (JSON.stringify(latest) === JSON.stringify(session.localConflict)) clearPendingChat(user.id, id);
          window.location.reload();
        }}>Gunakan versi akun</button>
        <Link className="block underline" href="/history">Kembali tanpa menghapus</Link>
      </section>
    );
  }
  return (
    <div className="h-dvh w-full overflow-hidden">
      <FAB />
      <InteractiveAiChat key={id} sessionId={id} createdAt={session.createdAt} result={session.result}
        formData={session.formData} initialSync={session.chatSync} history={session.chat} onReset={onReset} />
    </div>
  );
}

export default function StepChat() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get('resume');
  const { user } = useAuth();
  const [discard, setDiscard] = useState(false);
  const draft = user && params.get('new') === '1' && !discard ? readCheckinDraft(user.id) : null;
  if (id) return <ResumeChat key={id} id={id} onReset={() => router.replace('/checkin?new=1')} />;
  if (draft) return (
    <section className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 px-6 text-[#1b365d]">
      <h1 className="text-2xl font-semibold">Lanjutkan pemeriksaan sebelumnya?</h1>
      <p>Jawabanmu tersimpan sampai langkah {draft.stepIndex + 1} dari 6. Memulai dari awal akan menghapus draf ini.</p>
      <button className="rounded-xl bg-[#1b365d] p-3 font-semibold text-white" onClick={() => router.replace('/checkin')}>Lanjutkan pemeriksaan</button>
      <button className="rounded-xl border border-brand-200 p-3" onClick={() => setDiscard(true)}>Hapus draf dan mulai baru</button>
      <Link className="text-center underline" href="/dashboard">Kembali ke beranda</Link>
    </section>
  );
  return <CheckinForm key={user?.id} startNew={params.get('new') === '1'} />;
}

function CheckinForm({ startNew }: { startNew: boolean }) {
  const { user, profile } = useAuth();
  const userId = user?.id ?? '';
  const [initial] = useState(() => readInitialCheckin(userId, startNew));
  const [stage, setStage] = useState<Stage>(initial.stage);
  const [stepIndex, setStepIndex] = useState(initial.stepIndex);
  const [formData, setFormData] = useState(initial.formData);
  const [editing, setEditing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [stepIndex, stage]);
  const [accompanyingInput, setAccompanyingInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isTakingLonger, setIsTakingLonger] = useState(false);
  const analysisRequest = useRef<AbortController | null>(null);
  const analysisDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = analysisDialog.current;
    if (!isLoading || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [isLoading]);
  useEffect(() => () => analysisRequest.current?.abort(), []);
  const [result, setResult] = useState(initial.result);
  const [sessionId, setSessionId] = useState(initial.sessionId);
  const [createdAt, setCreatedAt] = useState(initial.createdAt);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  useEffect(() => {
    if (!startNew) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('new') !== '1') return;
    clearCheckinProgress(userId);
    url.searchParams.delete('new');
    window.history.replaceState(null, '', url);
  }, [userId, startNew]);

  // Simpan otomatis setiap ada perubahan, kecuali saat hasil sudah keluar
  // atau form masih kosong di tahap awal.
  useEffect(() => {
    if (result || !userId) return;
    if (stepIndex === 0 && !formData.mainSymptom?.trim()) {
      clearCheckinDraft(userId);
      return;
    }
    saveCheckinDraft(userId, { stage, stepIndex, formData });
  }, [stage, stepIndex, formData, result, userId]);

  const updateForm = (patch: Partial<SymptomPayload>) => {
    setErrorMessage(null);
    setFormData((previous) => ({ ...previous, ...patch }));
  };

  const toggleAccompanying = (symptom: string) => {
    const selected = formData.accompanyingSymptoms ?? [];
    if (symptom !== NO_ACCOMPANYING && !selected.includes(symptom) && selected.length >= 50) {
      setErrorMessage('Maksimal 50 gejala penyerta. Hapus satu untuk menambah gejala lain.');
      return;
    }
    if (symptom === NO_ACCOMPANYING) setAccompanyingInput('');
    setErrorMessage(null);
    setFormData((previous) => {
      const current = previous.accompanyingSymptoms ?? [];

      if (symptom === NO_ACCOMPANYING) {
        return { ...previous, accompanyingSymptoms: current.includes(symptom) ? [] : [symptom] };
      }

      const withoutNone = current.filter((item) => item !== NO_ACCOMPANYING);
      const next = withoutNone.includes(symptom)
        ? withoutNone.filter((item) => item !== symptom)
        : [...withoutNone, symptom];

      return { ...previous, accompanyingSymptoms: next };
    });
  };

  const addCustomAccompanying = () => {
    const value = accompanyingInput.trim();
    if (!value) return;
    const selected = formData.accompanyingSymptoms ?? [];
    if (value !== NO_ACCOMPANYING && !selected.includes(value) && selected.length >= 50) {
      setErrorMessage('Maksimal 50 gejala penyerta. Hapus satu untuk menambah gejala lain.');
      return false;
    }
    setErrorMessage(null);
    if (value === NO_ACCOMPANYING) {
      updateForm({ accompanyingSymptoms: [NO_ACCOMPANYING] });
      setAccompanyingInput('');
      return;
    }

    setFormData((previous) => {
      const current = (previous.accompanyingSymptoms ?? []).filter(
        (item) => item !== NO_ACCOMPANYING
      );
      return {
        ...previous,
        accompanyingSymptoms: current.includes(value) ? current : [...current, value],
      };
    });
    setAccompanyingInput('');
  };

  const handleNext = () => {
    setErrorMessage(null);

    if (stepIndex === 0) {
      const value = formData.mainSymptom.trim();
      if (!value) {
        setErrorMessage('Tuliskan atau pilih keluhan utama terlebih dahulu.');
        return;
      }
      updateForm({ mainSymptom: value });
    }

    if (stepIndex === 1 && !formData.duration) {
      setErrorMessage('Pilih perkiraan durasi gejalanya.');
      return;
    }

    if (stepIndex === 2 && !formData.severity) {
      setErrorMessage('Pilih seberapa berat keluhanmu.');
      return;
    }
    if (stepIndex === 4 && !formData.anxietyBefore) {
      setErrorMessage('Pilih tingkat kecemasanmu.');
      return;
    }
    if (stepIndex === 3) {
      const custom = accompanyingInput.trim();
      if (custom && addCustomAccompanying() === false) return;
    }

    if (stepIndex === TOTAL_STEPS - 1 && !formData.bpjsPreference) {
      setErrorMessage('Pilih salah satu jawaban, termasuk pilihan untuk tidak menjawab.');
      return;
    }
    if (editing || stepIndex === TOTAL_STEPS - 1) {
      setEditing(false);
      setStage('review');
      return;
    }

    setStepIndex((index) => index + 1);
  };

  const goToStep = (index: number) => {
    setErrorMessage(null);
    setEditing(stage === 'review');
    setStepIndex(index);
    setStage('questions');
  };

  const handleSubmit = async () => {
    if (analysisRequest.current) return;
    setErrorMessage(null);

    // Proteksi login: jika user belum terautentikasi, simpan draft dulu
    // supaya jawaban tidak hilang saat kembali dari halaman login,
    // lalu tampilkan modal login.
    if (!user) {
      setShowAuthPrompt(true);
      return;
    }

    const controller = new AbortController();
    analysisRequest.current = controller;
    setIsTakingLonger(false);
    setIsLoading(true);
    const slowTimer = setTimeout(() => setIsTakingLonger(true), 4_000);
    setShowAuthPrompt(false);

    // Sertakan profil kesehatan sebagai konteks personalisasi AI bila ada.
    const cachedProfile = readProfileCache<UserProfile>(user.id);
    const activeProfile = profile ?? cachedProfile;
    const payload: SymptomPayload = {
      ...formData,
      // Older accounts can have an automatically seeded age. Confirm it before use.
      ageRange: formData.ageRange ?? (activeProfile?.age_range === 'dewasa_muda' ? undefined : activeProfile?.age_range),
      specialConditions:
        activeProfile?.conditions?.length ? activeProfile.conditions : undefined,
      tonePreference: activeProfile?.tone_pref ?? undefined,
      detailPreference: activeProfile?.detail_pref ?? undefined,
    };

    try {
      const response = await authenticatedFetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
      });

      if (response.status === 401) {
        setShowAuthPrompt(true);
        return;
      }
      if (response.status === 429) {
        setErrorMessage('Terlalu banyak permintaan. Tunggu satu menit lalu coba lagi.');
        return;
      }
      const json = await response.json();
      if (response.status === 422) {
        setErrorMessage(INVALID_INTAKE);
        return;
      }
      if (!response.ok || !json.success) {
        throw new Error(json.error || 'Gagal memproses data gejala');
      }

      if (controller.signal.aborted) return;
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      setSessionId(id);
      setCreatedAt(createdAt);
      setResult(json.data as TriageResult);
      clearCheckinDraft(user.id);
      saveTriageSession(user.id, { id, createdAt, formData, result: json.data });

      try {
        const session: SessionHistoryItem = {
          chat: [],
          id,
          symptomName: formData.mainSymptom,
          duration: formData.duration || 'Beberapa saat',
          urgencyLevel: json.data.urgencyLevel,
          reasoning: json.data.reasoning,
          createdAt,
          doctorSummary: json.data.doctorSummary,
          formData,
          result: json.data,
        };
        const existing = readSessions<SessionHistoryItem>(user.id);
        saveSessions(user.id, [session, ...existing]);
        void saveHealthSession(user.id, session, formData, json.data).then(() => {
          saveSessions(user.id, readSessions<SessionHistoryItem>(user.id).filter(item => item.id !== session.id));
        }).catch(() => {
          // Pending owned history will be retried when opening the dashboard.
        });
      } catch (storageError) {
        console.warn('Gagal menyimpan sesi ke riwayat lokal:', storageError);
      }
    } catch (error: unknown) {
      if (!controller.signal.aborted) {
        if (error instanceof SessionExpiredError) {
          setShowAuthPrompt(true);
          return;
        }
        setErrorMessage(error instanceof Error && error.message.startsWith('Analisis belum ')
          ? error.message
          : 'Hasil belum bisa ditampilkan. Jawabanmu masih di sini. Coba analisis lagi.');
      }
    } finally {
      clearTimeout(slowTimer);
      analysisRequest.current = null;
      setIsLoading(false);
    }
  };

  const handleCloseAuthPrompt = () => {
    setShowAuthPrompt(false);
  };

  const handleReset = () => {
    clearCheckinProgress(userId);
    setResult(null);
    setStage('questions');
    setStepIndex(0);
    setFormData(INITIAL_FORM);
    setEditing(false);
    setAccompanyingInput('');
    setErrorMessage(null);
  };

  if (result && result === initial.result && 'resumeId' in initial && initial.resumeId) {
    return <ResumeChat id={initial.resumeId} onReset={handleReset} />;
  }
  if (result) {
    return (
      <div className="h-dvh w-full overflow-hidden">
        <FAB />
        <InteractiveAiChat result={result} formData={formData} sessionId={sessionId} createdAt={createdAt} onReset={handleReset} />
      </div>
    );
  }

  const review = stage === 'review';
  const step = STEP_META[stepIndex];
  const answers = [
    formData.mainSymptom,
    formData.duration,
    SEVERITY_OPTIONS.find(option => option.value === formData.severity)?.label,
    formData.accompanyingSymptoms?.join(', ') || 'Tidak ada',
    formData.anxietyBefore && ANXIETY_LABELS[formData.anxietyBefore - 1],
    BPJS_OPTIONS.find(option => option.value === formData.bpjsPreference)?.label,
  ];
  const accompanying = formData.accompanyingSymptoms ?? [];
  const choices = [...new Set([...ACCOMPANYING_OPTIONS, ...accompanying])];

  return (
    <div className={styles.page}>
      <div className={styles.layout}>
        <aside className={styles.progress}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold sm:text-2xl">Progres check-in</h2>
            <FAB inline />
          </div>
          <p className="text-sm text-brand-700 sm:text-base">
            {review ? 'Semua langkah selesai' : 'Langkah ' + (stepIndex + 1) + ' dari ' + TOTAL_STEPS}
            {!review && <span className="lg:hidden"> · {step.title}</span>}
          </p>
          <progress className={styles.meter} aria-label="Progres check-in" max={TOTAL_STEPS} value={review ? TOTAL_STEPS : stepIndex + 1} />
          <ol className="hidden space-y-2.5 lg:block">
            {STEP_META.map((item, index) => {
              const done = review || index < stepIndex;
              return (
                <li key={item.title}>
                  <button type="button" disabled={!done || isLoading} onClick={() => goToStep(index)}
                    className={styles.step} aria-current={!review && index === stepIndex ? 'step' : undefined}>
                    <span className={styles.number}>{done ? <Check size={18} /> : index + 1}</span>
                    <span className="min-w-0">
                      <span className="block text-lg font-semibold">{item.title}</span>
                      <span className="block truncate text-sm text-slate-600">{done ? answers[index] : item.helper}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        <section className={styles.card} aria-labelledby="checkin-title">
          <HeartPulse className={styles.heart} strokeWidth={1.25} aria-hidden="true" />
          <h1 ref={heading} tabIndex={-1} id="checkin-title" className="text-2xl leading-tight font-semibold tracking-tight text-balance outline-none sm:text-[clamp(26px,2.3vw,34px)]">
            {review ? 'Tinjau jawabanmu' : step.question}
          </h1>
          <p className="mt-2 mb-6 leading-6 text-slate-600">
            {review ? 'Periksa kembali jawabanmu sebelum memulai analisis.' : step.hint}
          </p>

          {review ? (
            <div className="divide-y divide-brand-100">
              {STEP_META.map((item, index) => (
                <div key={item.title} className="flex items-center justify-between gap-4 py-2">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-600">{item.title}</p>
                    <p className="font-medium break-words">{answers[index]}</p>
                  </div>
                  <button disabled={isLoading} onClick={() => goToStep(index)} aria-label={'Ubah ' + item.title}
                    className="flex items-center gap-2 rounded-lg p-3 text-sm font-semibold text-[#005a9c] hover:bg-blue-50">
                    <Pencil size={15} /> Ubah
                  </button>
                </div>
              ))}
              {profile?.age_range === 'dewasa_muda' && (
                <label className="flex items-center gap-3 py-3 text-sm">
                  <input type="checkbox" className="size-5" checked={formData.ageRange === 'dewasa_muda'}
                    onChange={event => updateForm({ ageRange: event.target.checked ? 'dewasa_muda' : undefined })} />
                  Gunakan rentang usia dewasa muda untuk pemeriksaan ini
                </label>
              )}
              <p className="pt-4 text-sm leading-6 text-slate-600">
                Hasil Medivue adalah panduan awal. Jika gejalanya terasa berat atau darurat, segera ke IGD atau hubungi 119.
              </p>
            </div>
          ) : (
            <div key={stepIndex} role="group" aria-labelledby="checkin-title">
              {stepIndex === 0 && (
                <>
                  <input className={styles.input} aria-label="Keluhan utama" maxLength={4000}
                    value={formData.mainSymptom} placeholder="Contoh: sakit kepala sejak semalam"
                    onChange={event => updateForm({ mainSymptom: event.target.value })}
                    onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) handleNext(); }} />
                  <p className="mt-6 mb-3 font-semibold">Pilihan cepat</p>
                  <div className={styles.chips}>
                    {SYMPTOM_CHIPS.map(chip => (
                      <button key={chip} aria-pressed={formData.mainSymptom === chip}
                        onClick={() => updateForm({ mainSymptom: chip })}>{chip}</button>
                    ))}
                  </div>
                </>
              )}
              {stepIndex === 1 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {DURATION_OPTIONS.map(option => (
                    <label key={option} className={styles.option}>
                      {option}
                      <input type="radio" name="duration" className="ml-auto" checked={formData.duration === option}
                        onChange={() => updateForm({ duration: option })} />
                    </label>
                  ))}
                </div>
              )}
              {stepIndex === 2 && (
                <div className="grid gap-3">
                  {SEVERITY_OPTIONS.map(option => (
                    <label key={option.value} className={styles.option} data-severity={option.value}>
                      <input type="radio" name="severity" checked={formData.severity === option.value}
                        onChange={() => updateForm({ severity: option.value })} />
                      <span><strong>{option.label}</strong>{option.description}</span>
                    </label>
                  ))}
                </div>
              )}
              {stepIndex === 3 && (
                <>
                  <div className={styles.chips}>
                    {choices.map(option => (
                      <button key={option} aria-pressed={accompanying.includes(option)} onClick={() => toggleAccompanying(option)}>
                        {accompanying.includes(option) && <Check size={16} className="shrink-0" />}{option}
                      </button>
                    ))}
                  </div>
                  <div className="mt-5 flex gap-2">
                    <input className={styles.input} aria-label="Gejala lain" maxLength={4000} value={accompanyingInput}
                      placeholder="Gejala lain (opsional)" onChange={event => setAccompanyingInput(event.target.value)}
                      onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) addCustomAccompanying(); }} />
                    <button aria-label="Tambahkan gejala" disabled={!accompanyingInput.trim()} onClick={addCustomAccompanying}
                      className="rounded-xl bg-[#005a9c] px-4 text-white disabled:opacity-40"><Plus size={20} /></button>
                  </div>
                </>
              )}
              {stepIndex === 4 && (
                <AnxietySlider value={formData.anxietyBefore ?? 0} onChange={value => updateForm({ anxietyBefore: value })} />
              )}
              {stepIndex === 5 && (
                <div className="grid gap-3">
                  {BPJS_OPTIONS.map(option => (
                    <label key={option.value} className={styles.option}>
                      <input type="radio" name="bpjs" checked={formData.bpjsPreference === option.value}
                        onChange={() => updateForm({ bpjsPreference: option.value })} />
                      <span><strong>{option.label}</strong>{option.description}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {errorMessage && <p role="alert" className="mt-4 text-sm font-medium text-danger-strong">{errorMessage}</p>}
          <div className={styles.actions}>
            {!review && stepIndex === 0 ? (
              <Link href="/dashboard"><ArrowLeft size={19} />Kembali</Link>
            ) : (
              <button disabled={isLoading} onClick={() => goToStep(review ? TOTAL_STEPS - 1 : stepIndex - 1)}>
                <ArrowLeft size={19} />Kembali
              </button>
            )}
            <button disabled={isLoading} onClick={review ? handleSubmit : handleNext}>
              {review ? (
                errorMessage ? 'Coba lagi' : 'Analisis sekarang'
              ) : editing ? 'Simpan perubahan' : stepIndex === TOTAL_STEPS - 1 ? 'Tinjau jawaban' : 'Lanjut'}
              <ArrowRight className="hidden sm:block" size={19} />
            </button>
          </div>
        </section>
      </div>
      {isLoading && (
        <dialog
          ref={analysisDialog}
          aria-labelledby="analysis-title"
          onCancel={() => analysisRequest.current?.abort()}
          className="fixed inset-0 m-auto w-[min(360px,90vw)] rounded-3xl bg-white px-6 py-7 text-center text-[#1b365d] shadow-xl backdrop:bg-slate-950/35 backdrop:backdrop-blur-sm"
        >
          <LoaderCircle aria-hidden="true" className="mx-auto size-11 text-[#005a9c] motion-safe:animate-spin" />
          <h2 id="analysis-title" className="mt-4 text-lg font-semibold">Menganalisis jawabanmu…</h2>
          <p role="status" className="mt-2 text-sm text-slate-600">
            {isTakingLonger && 'Analisis masih berjalan. Jawabanmu tersimpan di perangkat ini.'}
          </p>
          <button type="button" onClick={() => analysisRequest.current?.abort()}
            className="mt-2 rounded-xl px-4 py-3 text-sm font-medium text-[#005a9c] hover:bg-blue-50">
            Batalkan analisis
          </button>
        </dialog>
      )}
      {showAuthPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="mx-auto w-full max-w-md rounded-2xl border border-brand-700/20 bg-white p-6 shadow-xl">
            <h2 className="text-xl font-semibold text-brand-700">Login diperlukan</h2>
            <p className="mt-2 text-sm text-slate-600">
              Silakan login untuk menganalisis gejala dan mendapatkan rekomendasi hasil triase.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={handleCloseAuthPrompt}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Batal
              </button>
              <Link
                href="/auth?redirect=/checkin"
                className="flex-1 rounded-xl bg-brand-500 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-brand-700"
              >
                Login sekarang
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

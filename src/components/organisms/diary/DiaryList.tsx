'use client';

import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { SkeletonLines } from '@/components/atoms/Skeleton';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { DiaryEntry } from '@/types/user';
import { useAuth } from '@/hooks/useAuth';
import { listDiaryEntries, addDiaryEntry, changeDiaryEntry } from '@/lib/supabase/records';
import { useFeedback } from '@/contexts/FeedbackContext';
import { ChevronLeft, ChevronRight, Droplet, Frown, Laugh, Meh, Moon, NotebookPen, Smile, SmilePlus } from 'lucide-react';
import { SearchBox, panel } from '@/app/dashboard/RecordList';

const faces = [Laugh, SmilePlus, Smile, Meh, Frown];
const SEVERITY_LABELS = ['Ringan sekali', 'Ringan', 'Sedang', 'Berat', 'Sangat berat'];

function severityTone(value: number) {
  if (value <= 2) return 'bg-surface text-brand-700 ring-brand-200';
  if (value === 3) return 'bg-warning-soft text-warning-strong ring-warning-line';
  return 'bg-danger-soft text-danger-strong ring-danger-line';
}

function EntryActions({ entry, userId, onDone }: {
  entry: DiaryEntry;
  userId: string;
  onDone: (updated: DiaryEntry | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(entry.note);
  const [severity, setSeverity] = useState(entry.severity);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useUnsavedChanges(editing && (note !== entry.note || severity !== entry.severity), 'Perubahan catatan belum disimpan. Tetap pergi?');

  async function submit(remove: boolean) {
    if (busy || (remove && !window.confirm('Hapus catatan ini secara permanen?'))) return;
    setBusy(true);
    setFailed(false);
    try {
      const updated = await changeDiaryEntry(userId, entry.id, remove ? null : { note: note.trim(), severity });
      setEditing(false);
      onDone(remove ? null : updated);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy} className="mt-3 min-w-0 space-y-3 text-sm">
      {editing && <>
        <textarea aria-label="Edit catatan" value={note} maxLength={1000} onChange={e => setNote(e.target.value)}
          className="block min-h-28 w-full rounded-xl border border-brand-200 p-3 text-base" />
        <select aria-label="Tingkat keluhan" className="min-h-11 rounded-xl border border-brand-200 px-3" value={severity} onChange={e => setSeverity(Number(e.target.value))}>
          {SEVERITY_LABELS.map((label, index) => <option key={label} value={index + 1}>{index + 1} · {label}</option>)}
        </select>
      </>}
      {failed && <p role="alert" className="text-red-700">Perubahan gagal. Periksa koneksi dan coba lagi.</p>}
      <div className="flex gap-5 font-semibold">
        {editing ? <>
          <button className="min-h-11 rounded-xl bg-[#1b365d] px-4 text-white disabled:opacity-60" disabled={!note.trim()} onClick={() => submit(false)}>Simpan perubahan</button>
          <button onClick={() => { setEditing(false); setFailed(false); }}>Batal</button>
        </> : <>
          <button className="min-h-11 text-blue-700" onClick={() => { setNote(entry.note); setSeverity(entry.severity); setEditing(true); setFailed(false); }}>Edit catatan</button>
          <button className="min-h-11 text-red-700" onClick={() => submit(true)}>Hapus</button>
        </>}
      </div>
    </fieldset>
  );
}

export default function DiaryList() {
  const { user } = useAuth();
  const userId = user?.id;
  const notify = useFeedback();
  const pendingId = useRef<string | null>(null);
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const firstEntry = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [day, setDay] = useState('');
  const [today, setToday] = useState(() => new Date());
  const [browsedMonth, setMonth] = useState<Date | null>(null);
  const month = browsedMonth ?? today;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function syncDate() {
      const now = new Date();
      setToday(previous => previous.toDateString() === now.toDateString() ? previous : now);
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      clearTimeout(timer);
      timer = setTimeout(syncDate, midnight.getTime() - now.getTime());
    }
    syncDate();
    window.addEventListener('focus', syncDate);
    window.addEventListener('pageshow', syncDate);
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', syncDate);
      window.removeEventListener('pageshow', syncDate);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);
  const [sleep, setSleep] = useState('');
  const [water, setWater] = useState('');
  const extra = [sleep && 'Tidur ' + sleep + ' jam', water && 'Minum air ' + water + ' gelas'].filter(Boolean).join(' · ');
  const [note, setNote] = useState('');
  const [severity, setSeverity] = useState(2);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');

  const content = [note.trim(), extra].filter(Boolean).join('\n');

  useUnsavedChanges(!!content, 'Catatan belum disimpan. Tinggalkan halaman dan buang draf?');

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    listDiaryEntries(userId)
      .then((data) => {
        if (cancelled) return;
        setEntries(data);
        setLoadFailed(false);
        setIsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setIsLoading(false);
        setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const handleAddEntry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userId || !note.trim() || content.length > 1000 || isSubmitting || isLoading) return;

    setIsSubmitting(true);
    setErrorMessage('');
    try {
      pendingId.current ??= crypto.randomUUID();
      const saved = await addDiaryEntry(userId, content, severity, pendingId.current);
      setEntries(previous => [saved, ...previous.filter(item => item.id !== saved.id)]);
      pendingId.current = null;
      notify('Catatan harian berhasil disimpan.', '/diary');
      setNote('');
      setSleep('');
      setWater('');
      setDay('');
      setFrom('');
      setUntil('');
      setMonth(null);
      setSeverity(2);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Catatan belum tersimpan. Periksa koneksi lalu coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const averageSeverity = useMemo(() => {
    if (entries.length === 0) return null;
    const total = entries.reduce((sum, entry) => sum + entry.severity, 0);
    return (total / entries.length).toFixed(1);
  }, [entries]);

  const todayKey = today.toDateString();
  const year = month.getFullYear();
  const index = month.getMonth();
  const offset = (new Date(year, index, 1).getDay() + 6) % 7;
  const days = new Date(year, index + 1, 0).getDate();
  const daily = new Map<string, number[]>();
  for (const entry of entries) {
    const key = new Date(entry.created_at).toDateString();
    const scores = daily.get(key) ?? [];
    scores.push(entry.severity);
    daily.set(key, scores);
  }
  const search = query.trim().toLowerCase();
  const matches = entries.filter(entry => {
    const date = new Date(entry.created_at);
    const iso = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    return (!day || date.toDateString() === day) && (!from || iso >= from) && (!until || iso <= until) &&
      entry.note.toLowerCase().includes(search);
  });

  function selectDay(key: string) {
    setFrom('');
    setUntil('');
    if (!daily.has(key)) {
      setDay(day === key ? '' : key);
      return;
    }
    setDay(key);
    setQuery('');
    // Wait for React to render the filtered list before moving focus.
    requestAnimationFrame(() => {
      const target = firstEntry.current;
      if (!target) return;
      target.focus({ preventScroll: true });
      target.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'center',
      });
    });
  }

  function changeMonth(delta: number) {
    const next = new Date(year, index + delta, 1);
    setMonth(next.getFullYear() === today.getFullYear() && next.getMonth() === today.getMonth() ? null : next);
    setDay('');
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Catatan harian</h1>
        <p className="mt-2 text-brand-700">Ruang kecil untuk memahami kondisi dan perasaanmu setiap hari.</p>
      </header>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)] lg:grid-rows-[auto_1fr]">
        <form onSubmit={handleAddEntry} className={panel + ' min-w-0 space-y-5 sm:p-6'}>
          <div>
            <h2 className="text-xl font-semibold">Bagaimana harimu?</h2>
            <p className="mt-1 text-sm text-brand-700">{today.toLocaleDateString('id-ID', { dateStyle: 'full' })}</p>
          </div>
          <fieldset className="min-w-0" disabled={isSubmitting}>
            <legend className="mb-2 text-sm font-medium">Seberapa berat keluhanmu hari ini?</legend>
            <div className="grid grid-cols-5 gap-1 sm:gap-3">
              {SEVERITY_LABELS.map((label, i) => {
                const Face = faces[i];
                return (
                  <button key={label} type="button" aria-pressed={severity === i + 1} onClick={() => setSeverity(i + 1)}
                    className="flex min-w-0 flex-col items-center gap-2 rounded-xl border border-brand-200 py-3 text-[11px] hover:bg-blue-50 aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-700 sm:text-xs">
                    <Face size={23} />{label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <label className="block text-sm font-medium">
            Apa yang ingin kamu ceritakan?
            <textarea required disabled={isSubmitting} maxLength={1000} value={note} onChange={e => setNote(e.target.value)}
              placeholder="Ceritakan yang kamu rasakan hari ini..." className="mt-2 block min-h-28 w-full rounded-xl border border-brand-200 bg-slate-50/60 p-3 leading-6 font-normal" />
            <span className="mt-1 block text-right text-xs text-brand-700">{content.length}/1.000</span>
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 rounded-xl border border-brand-200 p-3 text-sm">
              <Moon size={19} />Tidur
              <input type="number" disabled={isSubmitting} min="0" max="24" step="0.5" value={sleep} onChange={e => setSleep(e.target.value)} placeholder="Opsional" className="min-w-0 flex-1 text-right" />jam
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-brand-200 p-3 text-sm">
              <Droplet size={19} />Minum air
              <input type="number" disabled={isSubmitting} min="0" value={water} onChange={e => setWater(e.target.value)} placeholder="Opsional" className="min-w-0 flex-1 text-right" />gelas
            </label>
          </div>
          {errorMessage && <p role="alert" className="text-sm text-danger-strong">{errorMessage}</p>}
          {content.length > 1000 && <p role="alert">Persingkat catatan agar totalnya maksimal 1.000 karakter.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-brand-700">Tulis secukupnya, tidak harus panjang.</p>
            <button disabled={isSubmitting || isLoading || !note.trim() || content.length > 1000} className="flex items-center gap-3 rounded-xl bg-[#1b365d] px-6 py-3 text-white hover:bg-brand-700 disabled:opacity-60">
              <NotebookPen size={18} />{isSubmitting ? 'Menyimpan…' : 'Simpan catatan'}
            </button>
          </div>
        </form>
        <aside className="min-w-0 space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <section className={panel}>
            <h2 className="text-xl font-semibold">Kalender catatan</h2>
            <div className="my-3 flex items-center text-sm">
              <strong className="mr-auto">{month.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</strong>
              <button aria-label="Bulan sebelumnya" onClick={() => changeMonth(-1)} className="p-2"><ChevronLeft size={18} /></button>
              <button aria-label="Bulan berikutnya" onClick={() => changeMonth(1)} className="p-2"><ChevronRight size={18} /></button>
            </div>
            <div className="grid grid-cols-7 place-items-center gap-y-1 text-sm">
              {['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(label => <span key={label} className="text-xs text-brand-700">{label}</span>)}
              {Array.from({ length: days }, (_, i) => {
                const date = new Date(year, index, i + 1);
                const key = date.toDateString();
                const scores = daily.get(key);
                const peak = scores && Math.max(...scores);
                return (
                  <button key={key} style={{ gridColumnStart: i === 0 ? offset + 1 : undefined }}
                    aria-current={key === todayKey ? 'date' : undefined}
                    aria-label={date.toLocaleDateString('id-ID', { dateStyle: 'long' }) + (peak ? ', tingkat tertinggi ' + peak + ' dari 5' : '')}
                    aria-pressed={day === key} onClick={() => selectDay(key)}
                    className="relative size-8 min-[375px]:size-9 rounded-full hover:bg-brand-100 aria-[current=date]:font-bold aria-[current=date]:ring-2 aria-[current=date]:ring-inset aria-[current=date]:ring-blue-600 aria-[current=date]:aria-pressed:bg-blue-700 aria-pressed:bg-[#1b365d] aria-pressed:text-white">
                    {i + 1}
                    {peak && <span className={'absolute bottom-0.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full ' + (peak >= 4 ? 'bg-rose-500' : peak === 3 ? 'bg-amber-500' : 'bg-emerald-500')} />}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-blue-100 pt-3 text-xs">
              <span title="Skor tertinggi per hari" className="flex gap-2"><span className="text-emerald-700">● 1–2</span><span className="text-amber-700">● 3</span><span className="text-rose-700">● 4–5</span></span>
              <button onClick={() => { setMonth(null); selectDay(todayKey); }} className="inline-flex items-center gap-1.5 font-medium text-blue-700"><span aria-hidden="true" className="size-3 rounded-full border-2 border-blue-600" />Hari ini</button>
              {day && <button className="text-blue-700" onClick={() => setDay('')}>Semua tanggal</button>}
            </div>
          </section>
          {entries.length > 0 && <section className={panel}>
            <h3 className="font-semibold">Rata-rata keluhan · 7 hari terakhir</h3>
            <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs">
              {Array.from({ length: 7 }, (_, i) => {
                const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i);
                const scores = daily.get(date.toDateString());
                const mean = scores && scores.reduce((a, b) => a + b, 0) / scores.length;
                return <div key={i} className="flex flex-col items-center gap-1">
                  <span>{mean ? mean.toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '–'}</span>
                  <div className="flex h-16 w-4 items-end rounded bg-blue-50">
                    <div className="w-full rounded bg-brand-600" style={{ height: (mean ?? 0) * 20 + '%' }} />
                  </div>
                  <span>{date.toLocaleDateString('id-ID', { weekday: 'short' })}</span>
                </div>;
              })}
            </div>
            <p className="mt-3 text-xs text-brand-700">Skala 1–5 · Tanda – berarti belum ada catatan.</p>
          </section>}
        </aside>
        <section className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Catatan sebelumnya ({matches.length})</h2>
            {averageSeverity && <span className="text-sm text-brand-700">Rata-rata keseluruhan {averageSeverity}/5</span>}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <div className="w-full min-[600px]:min-w-44 min-[600px]:flex-1"><SearchBox value={query} placeholder="Cari catatan..." onChange={setQuery} /></div>
            <label>Dari <input className="min-h-11 rounded-xl border border-brand-200 bg-white px-2" type="date" max={until} value={from} onChange={e => { setDay(''); setFrom(e.target.value); }} /></label>
            <label>Sampai <input className="min-h-11 rounded-xl border border-brand-200 bg-white px-2" type="date" min={from} value={until} onChange={e => { setDay(''); setUntil(e.target.value); }} /></label>
            {(day || from || until) && <button className="text-blue-700" onClick={() => { setFrom(''); setUntil(''); setDay(''); }}>Semua tanggal</button>}
          </div>
          {loadFailed && !isLoading && <div role="alert" className={panel}>Catatan sebelumnya belum bisa dimuat. <button className="font-semibold underline" onClick={() => { setIsLoading(true); setAttempt(n => n + 1); }}>Coba lagi</button></div>}
          {isLoading ? <SkeletonLines /> : !matches.length ? !loadFailed && (
            <p className={panel}>{entries.length ? 'Tidak ada catatan yang cocok.' : 'Belum ada catatan. Tulis catatan pertamamu di atas.'}</p>
          ) : matches.map((entry, index) => (
            <details key={entry.id} className={panel + ' group'}>
              <summary ref={index === 0 ? firstEntry : undefined} className="flex cursor-pointer list-none flex-wrap items-center gap-4">
                <time dateTime={entry.created_at} className="rounded-xl bg-blue-50 px-3 py-2 text-sm">
                  {new Date(entry.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                </time>
                <span className="min-w-32 flex-1 truncate group-open:hidden">{entry.note}</span>
                <span className={severityTone(entry.severity) + ' ml-auto rounded-xl px-4 py-1 text-sm ring-1'}>{SEVERITY_LABELS[entry.severity - 1]} · {entry.severity}/5</span>
                <ChevronRight size={19} className="text-blue-700 group-open:rotate-90" />
              </summary>
              <p className="mt-4 break-words whitespace-pre-wrap">{entry.note}</p>
              {userId && <EntryActions entry={entry} userId={userId} onDone={updated => {
                setEntries(current => updated ? current.map(item => item.id === entry.id ? updated : item) : current.filter(item => item.id !== entry.id));
                notify(updated ? 'Catatan berhasil diperbarui' : 'Berhasil dihapus', '/diary', 'center');
              }} />}
            </details>
          ))}
        </section>
      </div>
    </div>
  );
}

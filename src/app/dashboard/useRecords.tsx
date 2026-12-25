'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useAuth } from '@/hooks/useAuth';
import { deleteDoctorLetter, listDoctorLetters, listHealthSessions } from '@/lib/supabase/records';
import { readSessions } from '@/lib/storage';
import type { DoctorLetterData } from '@/types/letter';
import type { SessionHistoryItem } from '@/types/session';
import SessionDetail from './SessionDetail';

export function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function useRecords() {
  const notify = useFeedback();
  const pathname = usePathname();
  const { user } = useAuth();
  const [detail, setDetail] = useState<SessionHistoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<SessionHistoryItem[]>([]);
  const [savedLetters, setSavedLetters] = useState<DoctorLetterData[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [lettersReady, setLettersReady] = useState(false);
  const [retries, setRetries] = useState(0);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const sessionsRequest = listHealthSessions(userId);
    void Promise.allSettled([sessionsRequest, listDoctorLetters(userId, sessionsRequest)]).then(([history, letters]) => {
      if (cancelled) return;
      setSessions(history.status === 'fulfilled' ? history.value.sessions : readSessions<SessionHistoryItem>(userId));
      if (letters.status === 'fulfilled') setSavedLetters(letters.value);
      setLettersReady(letters.status === 'fulfilled');
      setLoading(false);
      setLoadError([history, letters].some(item => item.status === 'rejected') || (history.status === 'fulfilled' && history.value.pending > 0));
    });
    return () => {
      cancelled = true;
    };
  }, [userId, retries]);

  async function removeLetter(letter: DoctorLetterData) {
    if (!userId) throw new Error('Login required');
    await deleteDoctorLetter(userId, letter);
    setSavedLetters(current => current.filter(item => item.documentId !== letter.documentId));
    setSessions(current => current.map(item => item.id === letter.sessionId ? { ...item, chatClosed: true } : item));
    setDetail(null);
    notify('Berhasil dihapus', pathname, 'center');
  }

  const completed = new Set(savedLetters.map(letter => letter.sessionId));
  const openChats = sessions.filter(item => item.chat && !item.chatClosed && item.formData && item.result && !completed.has(item.id));
  const empty = loading ? 'Memuat data…' : loadError ? 'Data belum tersedia.' : null;
  const alert = (
    <>
      {loadError && (
        <div role="alert" className="mt-5 rounded-xl bg-warning-soft p-3 text-warning-strong">
          Sebagian data belum bisa disinkronkan. <button disabled={loading} onClick={() => { setLoading(true); setRetries(n => n + 1); }} className="underline">Coba lagi</button>
        </div>
      )}
    </>
  );
  const modal = (
    <>
      {detail && userId && (
        <SessionDetail
          session={detail}
          lettersReady={lettersReady}
          userId={userId}
          date={formatDate(detail.createdAt)}
          letters={savedLetters.filter(letter => letter.sessionId === detail.id)}
          onSaved={letter => setSavedLetters(current => [letter, ...current])}
          onDeleteLetter={removeLetter}
          onClose={() => setDetail(null)}
          onDeleted={() => {
            setSessions(current => current.filter(item => item.id !== detail.id));
            setDetail(null);
            notify('Berhasil dihapus', pathname, 'center');
          }}
        />
      )}
    </>
  );

  return { sessions, savedLetters, loading, empty, alert, modal, setDetail, openChats, lettersReady, removeLetter };
}

import { supabase } from './client';
import type { SessionHistoryItem } from '@/types/session';
import type { DoctorLetterData } from '@/types/letter';
import type { SymptomPayload, TriageResult } from '@/types/triage';
import type { DiaryEntry } from '@/types/user';
import { readSessions, saveSessions } from '@/lib/storage';

type SessionRow = {
  id: string;
  symptoms: Partial<SymptomPayload>;
  answers: { doctorSummary?: TriageResult['doctorSummary']; result?: TriageResult; doctorLetter?: DoctorLetterData };
  urgency_level: TriageResult['urgencyLevel'];
  reasoning: string | null;
  created_at: string;
};

function toSession(row: SessionRow): SessionHistoryItem {
  return {
    id: row.id,
    symptomName: row.symptoms?.mainSymptom || 'Keluhan tercatat',
    duration: row.symptoms?.duration,
    urgencyLevel: row.urgency_level,
    reasoning: row.reasoning ?? '',
    createdAt: row.created_at,
    doctorSummary: row.answers?.result?.doctorSummary ?? row.answers?.doctorSummary,
  };
}

export async function saveHealthSession(userId: string, item: SessionHistoryItem, formData?: SymptomPayload, result?: TriageResult) {
  // Legacy IDs were timestamps. Derive a stable account-specific UUID for import.
  let id = item.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${userId}:${id}`)));
    digest[6] = (digest[6] & 0x0f) | 0x50;
    digest[8] = (digest[8] & 0x3f) | 0x80;
    const hex = Array.from(digest.slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
    id = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  const { error } = await supabase.from('symptom_sessions').upsert({
    id,
    user_id: userId,
    symptoms: formData ?? { mainSymptom: item.symptomName, duration: item.duration },
    answers: result ? { result } : { doctorSummary: item.doctorSummary },
    urgency_level: item.urgencyLevel,
    reasoning: item.reasoning,
    next_steps: result?.nextSteps ?? [],
    created_at: item.createdAt,
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function listHealthSessions(userId: string) {
  // Older history already keyed by this account can safely be imported once.
  const pending = readSessions<SessionHistoryItem>(userId);
  const synced = new Set<string>();
  for (const item of pending) {
    try {
      await saveHealthSession(userId, item, item.formData, item.result);
      synced.add(item.id);
    } catch {
      // Keep unsynced entries for the next attempt.
    }
  }
  if (synced.size) saveSessions(userId, readSessions<SessionHistoryItem>(userId).filter(item => !synced.has(item.id)));
  const { data, error } = await supabase.from('symptom_sessions')
    .select('id,symptoms,answers,urgency_level,reasoning,created_at')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  const sessions = (data as SessionRow[]).map(toSession);
  const unsynced = pending.filter(item => !synced.has(item.id) && !sessions.some(row => row.id === item.id));
  return { sessions: [...unsynced, ...sessions].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), pending: unsynced.length };
}

export async function saveDoctorLetter(userId: string, letter: DoctorLetterData, session?: SessionHistoryItem) {
  const { error } = await supabase.from('doctor_letters').upsert({
    user_id: userId, document_id: letter.documentId, letter,
  }, { onConflict: 'user_id,document_id' });
  if (!error) return;
  if (error.code !== 'PGRST205' || !session?.id) throw error;

  // Older deployments already have an owner-protected session JSON column.
  // Preserve the letter there until the dedicated table migration is deployed.
  await saveHealthSession(userId, session, session.formData, session.result);
  const current = await supabase.from('symptom_sessions').select('answers')
    .eq('user_id', userId).eq('id', session.id).single();
  if (current.error) throw current.error;
  const updated = await supabase.from('symptom_sessions')
    .update({ answers: { ...current.data.answers, doctorLetter: letter } })
    .eq('user_id', userId).eq('id', session.id).select('id').single();
  if (updated.error) throw updated.error;
}

export async function listDoctorLetters(userId: string): Promise<DoctorLetterData[]> {
  const { data, error } = await supabase.from('doctor_letters').select('letter')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error && error.code !== 'PGRST205') throw error;
  const legacy = await supabase.from('symptom_sessions').select('answers')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (legacy.error) throw legacy.error;
  const letters = (data ?? []).map(row => row.letter as DoctorLetterData);
  const known = new Set(letters.map(letter => letter.documentId));
  for (const row of legacy.data) {
    const letter = row.answers?.doctorLetter as DoctorLetterData | undefined;
    if (letter?.documentId && !known.has(letter.documentId)) {
      letters.push(letter);
      known.add(letter.documentId);
    }
  }
  return letters;
}

export async function listDiaryEntries(userId: string): Promise<DiaryEntry[]> {
  const { data, error } = await supabase.from('diary_entries').select('id,note,severity,created_at')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function addDiaryEntry(userId: string, note: string, severity: number, id: string): Promise<DiaryEntry> {
  const { data, error } = await supabase.from('diary_entries')
    .upsert({ id, user_id: userId, note, severity }, { onConflict: 'id' })
    .select('id,note,severity,created_at').single();
  if (error) throw error;
  return data;
}

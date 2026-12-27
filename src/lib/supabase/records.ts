import { escalateChat } from '@/lib/rules/redFlags';
import { supabase } from './client';
import type { ChatMessage, SessionHistoryItem } from '@/types/session';
import type { DoctorLetterData } from '@/types/letter';
import type { SymptomPayload, TriageResult } from '@/types/triage';
import type { DiaryEntry } from '@/types/user';
import { clearPendingChat, clearTriageSession, readPendingChat, readTriageSession, readSessions, savePendingChat, saveSessions } from '@/lib/storage';

type SessionRow = {
  id: string;
  symptoms: Partial<SymptomPayload>;
  answers: {
    doctorSummary?: TriageResult['doctorSummary'];
    result?: TriageResult;
    doctorLetter?: DoctorLetterData;
    chat?: ChatMessage[];
    chatClosed?: boolean;
  };
  urgency_level: TriageResult['urgencyLevel'];
  reasoning: string | null;
  created_at: string;
};

function extractEmbedded(rows: Pick<SessionRow, 'id' | 'created_at' | 'answers'>[]) {
  return rows.flatMap(row => {
    const letter = row.answers?.doctorLetter;
    return letter?.documentId ? [{ ...letter, sessionId: row.id, savedAt: row.created_at }] : [];
  });
}

function toSession(row: SessionRow): SessionHistoryItem {
  return {
    id: row.id,
    symptomName: row.symptoms?.mainSymptom || 'Keluhan tercatat',
    duration: row.symptoms?.duration,
    urgencyLevel: row.urgency_level,
    reasoning: row.reasoning ?? '',
    createdAt: row.created_at,
    formData: row.symptoms?.mainSymptom ? row.symptoms as SymptomPayload : undefined,
    result: row.answers?.result ?? undefined,
    chat: Array.isArray(row.answers?.chat) ? row.answers.chat : undefined,
    chatClosed: row.answers?.chatClosed,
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
    answers: result ? { result, chat: item.chat } : { doctorSummary: item.doctorSummary },
    urgency_level: item.urgencyLevel,
    reasoning: item.reasoning,
    next_steps: result?.nextSteps ?? [],
    created_at: item.createdAt,
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

function isPrefix(a: ChatMessage[], b: ChatMessage[]) {
  return a.length <= b.length && a.every((m, i) =>
    m.id === b[i].id && m.role === b[i].role && m.content === b[i].content);
}

export type ChatSync = 'synced' | 'local' | 'failed' | 'conflict';

// Only append if no other tab has added a message or saved an embedded letter.
async function syncChat(userId: string, id: string, messages: ChatMessage[]) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase.from('symptom_sessions')
      .select('answers').eq('user_id', userId).eq('id', id).single();
    if (error) throw error;
    const answers: SessionRow['answers'] = data.answers;
    const existing = answers.chat ?? [];
    if (isPrefix(messages, existing)) return 'synced';
    if (answers.chatClosed || answers.doctorLetter || !isPrefix(existing, messages)) return 'conflict';
    const result = answers.result && escalateChat(answers.result, messages);
    const escalation = result && result !== answers.result
      ? { urgency_level: result.urgencyLevel, reasoning: result.reasoning, next_steps: result.nextSteps }
      : {};
    const updated = await supabase.from('symptom_sessions').update({
      ...escalation, answers: { ...answers, result, chat: messages },
    })
      .eq('user_id', userId).eq('id', id)
      .is('answers->chatClosed', null).is('answers->doctorLetter', null)
      .is(`answers->chat->${existing.length}`, null).select('id');
    if (updated.error) throw updated.error;
    if (updated.data.length) return 'synced';
  }
  throw new Error('Chat changed');
}

export async function persistChat(userId: string, id: string, messages: ChatMessage[]): Promise<ChatSync> {
  const previous = readPendingChat(userId, id);
  if (previous && !isPrefix(previous, messages)) return 'conflict';
  const cached = savePendingChat(userId, id, messages);
  try {
    const status = await syncChat(userId, id, messages);
    const pending = readPendingChat(userId, id);
    if (status === 'synced' && pending && isPrefix(pending, messages)) clearPendingChat(userId, id);
    return status;
  } catch {
    return cached ? 'local' : 'failed';
  }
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
  const history = [...unsynced, ...sessions].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const activeId = readTriageSession(userId)?.id;
  let pendingChats = 0;
  for (const item of history) {
    if (!item.result || !item.formData || item.chatClosed) continue;
    if (item.id === activeId) item.chat ??= [];
    const local = readPendingChat(userId, item.id);
    if (!local) continue;
    const remote = item.chat ?? [];
    if (isPrefix(local, remote)) {
      const latest = readPendingChat(userId, item.id);
      if (latest && isPrefix(latest, remote)) clearPendingChat(userId, item.id);
      continue;
    }
    if (!isPrefix(remote, local)) {
      item.chatSync = 'conflict';
      item.localConflict = local;
    } else {
      item.chat = local;
      item.chatSync = await persistChat(userId, item.id, local);
    }
    if (item.chatSync !== 'synced') pendingChats++;
  }
  for (const item of history) {
    if (!item.result || !item.chat?.length) continue;
    const current = escalateChat(item.result, item.chat);
    if (current === item.result) continue;
    item.result = current;
    item.urgencyLevel = current.urgencyLevel;
    item.reasoning = current.reasoning;
  }
  const embeddedLetters = extractEmbedded(data);
  return { sessions: history, pending: unsynced.length + pendingChats, embeddedLetters };
}

export async function deleteHealthSession(userId: string, id: string) {
  if (readSessions<SessionHistoryItem>(userId).some(item => item.id === id)) {
    throw new Error('Session pending sync');
  }
  const table = supabase.from('symptom_sessions');
  const { data, error } = await table.select('answers').eq('user_id', userId).eq('id', id).single();
  if (error) throw error;

  // Preserve letters embedded in legacy sessions before deleting their only copy.
  const embedded = data.answers?.doctorLetter as DoctorLetterData | undefined;
  if (embedded) {
    const saved = await supabase.from('doctor_letters').upsert({
      user_id: userId, document_id: embedded.documentId, letter: { ...embedded, sessionId: id },
    }, { onConflict: 'user_id,document_id', ignoreDuplicates: true });
    if (saved.error) throw saved.error;
  }
  const query = table.delete().eq('user_id', userId).eq('id', id);
  const guarded = embedded
    ? query.eq('answers->doctorLetter->>documentId', embedded.documentId)
    : query.is('answers->doctorLetter', null);
  const deleted = await guarded.select('id').single();
  if (deleted.error) throw deleted.error;
  clearPendingChat(userId, id);
  if (readTriageSession(userId)?.id === id) clearTriageSession(userId);
}

export async function saveDoctorLetter(userId: string, letter: DoctorLetterData, session?: SessionHistoryItem) {
  const linked = session ? { ...letter, sessionId: session.id } : letter;
  const { error } = await supabase.from('doctor_letters').upsert({
    user_id: userId, document_id: letter.documentId, letter: linked,
  }, { onConflict: 'user_id,document_id' });
  if (!error) return;
  if (error.code !== 'PGRST205' || !session?.id) throw error;

  // Older deployments already have an owner-protected session JSON column.
  // Preserve the letter there until the dedicated table migration is deployed.
  await saveHealthSession(userId, session, session.formData, session.result);
  const current = await supabase.from('symptom_sessions').select('answers')
    .eq('user_id', userId).eq('id', session.id).single();
  if (current.error) throw current.error;
  const answers: SessionRow['answers'] = current.data.answers;
  if (answers.doctorLetter?.documentId === linked.documentId) return;
  if (answers.chatClosed || answers.doctorLetter) throw new Error('Session already closed');
  // Do not overwrite a newer chat or another tab's letter with a stale snapshot.
  const updated = await supabase.from('symptom_sessions')
    .update({ answers: { ...answers, doctorLetter: linked } })
    .eq('user_id', userId).eq('id', session.id)
    .is('answers->chatClosed', null).is('answers->doctorLetter', null)
    .is(`answers->chat->${answers.chat?.length ?? 0}`, null).select('id').single();
  if (updated.error) throw updated.error;
}

export async function deleteDoctorLetter(userId: string, letter: DoctorLetterData) {
  const { documentId, sessionId } = letter;
  // A migrated document may also exist inside the session. Update that copy
  // first so the standalone letter stays available if the update fails.
  if (sessionId) {
    const table = supabase.from('symptom_sessions');
    const { data, error } = await table.select('answers').eq('user_id', userId).eq('id', sessionId).maybeSingle();
    if (error) throw error;
    if (data) {
      const answers: SessionRow['answers'] = { ...data.answers, chatClosed: true };
      const embeddedId = answers.doctorLetter?.documentId;
      if (embeddedId === documentId) delete answers.doctorLetter;
      const update = table.update({ answers }).eq('user_id', userId).eq('id', sessionId)
        .is(`answers->chat->${answers.chat?.length ?? 0}`, null);
      const guarded = embeddedId
        ? update.eq('answers->doctorLetter->>documentId', embeddedId)
        : update.is('answers->doctorLetter', null);
      const updated = await guarded.select('id').single();
      if (updated.error) throw updated.error;
    }
  }
  const deleted = await supabase.from('doctor_letters').delete()
    .eq('user_id', userId).eq('document_id', documentId).select('document_id');
  if (deleted.error && deleted.error.code !== 'PGRST205') throw deleted.error;
  if (!deleted.data?.length) {
    // Legacy-only documents and retries may already be absent.
    const remaining = await listDoctorLetters(userId);
    if (remaining.some(item => item.documentId === documentId)) throw new Error('Letter still exists');
  }
  if (sessionId) {
    clearPendingChat(userId, sessionId);
    if (readTriageSession(userId)?.id === sessionId) clearTriageSession(userId);
  }
}

export async function listDoctorLetters(userId: string, history?: ReturnType<typeof listHealthSessions>): Promise<DoctorLetterData[]> {
  const { data, error } = await supabase.from('doctor_letters').select('letter,created_at')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error && error.code !== 'PGRST205') throw error;
  // Share the dashboard read. A standalone deletion check still needs a fresh lookup.
  let embedded = await history?.then(result => result.embeddedLetters, () => undefined);
  if (!embedded) {
    const legacy = await supabase.from('symptom_sessions').select('id,answers,created_at')
      .eq('user_id', userId).order('created_at', { ascending: false });
    if (legacy.error) throw legacy.error;
    embedded = extractEmbedded(legacy.data);
  }
  const letters: DoctorLetterData[] = (data ?? []).map(row => ({ ...row.letter, savedAt: row.created_at }));
  const known = new Map(letters.map(letter => [letter.documentId, letter]));
  for (const letter of embedded) {
    const existing = known.get(letter.documentId);
    if (existing) existing.sessionId ??= letter.sessionId;
    else {
      letters.push(letter);
      known.set(letter.documentId, letter);
    }
  }
  return letters.sort((a, b) => Date.parse(b.savedAt!) - Date.parse(a.savedAt!));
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

export async function changeDiaryEntry(userId: string, id: string, changes: Pick<DiaryEntry, 'note' | 'severity'> | null) {
  const table = supabase.from('diary_entries');
  const mutation = changes ? table.update(changes) : table.delete();
  const { data, error } = await mutation.eq('user_id', userId).eq('id', id)
    .select('id,note,severity,created_at').single();
  if (error || !data) throw new Error('Catatan belum diperbarui');
  return data as DiaryEntry;
}

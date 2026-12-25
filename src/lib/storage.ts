import type { ChatMessage } from '@/types/session';

/**
 * Penyimpanan lokal Medivue.
 *
 * Data lama (prefix "tenangcek") tetap dibaca lalu dipindahkan ke prefix baru
 * agar riwayat pengguna tidak hilang setelah rebranding.
 */

const SESSION_PREFIX = 'medivue_sessions_';
const LEGACY_SESSION_PREFIX = 'tenangcek_sessions_';


function readArray<T>(key: string): T[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function writeArray<T>(key: string, value: T[]) {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function migrate<T>(nextKey: string, legacyKey: string, value: T[] | null) {
  if (value && value.length > 0) {
    writeArray(nextKey, value);
  }
}

export function getSessionStorageKey(userId?: string | null) {
  return `${SESSION_PREFIX}${userId || 'guest'}`;
}

export function readSessions<T>(userId?: string | null): T[] {
  const key = getSessionStorageKey(userId);
  const current = readArray<T>(key);
  if (current) return current;

  const legacy = readArray<T>(`${LEGACY_SESSION_PREFIX}${userId || 'guest'}`);
  migrate(key, `${LEGACY_SESSION_PREFIX}${userId || 'guest'}`, legacy);
  return legacy ?? [];
}

export function saveSessions<T>(userId: string | null | undefined, sessions: T[]) {
  writeArray(getSessionStorageKey(userId), sessions);
}

const CHECKIN_DRAFT_KEY = 'medivue_checkin_draft';

export interface CheckinDraft {
  stage: 'intro' | 'questions' | 'review';
  stepIndex: number;
  // Disimpan sebagai unknown agar tidak ada dependensi tipe sirkular di runtime.
  formData: unknown;
}

function readJson(key: string): unknown | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Penyimpanan penuh atau diblokir: abaikan agar alur tetap berjalan.
  }
}

function isValidDraft(value: unknown): value is CheckinDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Record<string, unknown>;
  const stage = draft.stage;
  const stepIndex = draft.stepIndex;
  return (
    (stage === 'intro' || stage === 'questions' || stage === 'review') &&
    typeof stepIndex === 'number' &&
    Number.isInteger(stepIndex) &&
    stepIndex >= 0 &&
    stepIndex <= 5 &&
    Boolean(draft.formData && typeof draft.formData === 'object')
  );
}

export function saveCheckinDraft(userId: string, draft: CheckinDraft) {
  writeJson(`${CHECKIN_DRAFT_KEY}_${userId}`, draft);
}

export function readCheckinDraft(userId: string): CheckinDraft | null {
  const parsed = readJson(`${CHECKIN_DRAFT_KEY}_${userId}`);
  return isValidDraft(parsed) ? parsed : null;
}

export function clearCheckinDraft(userId: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${CHECKIN_DRAFT_KEY}_${userId}`);
  } catch {
    // Abaikan agar alur tetap berjalan.
  }
}

// Pointer to the current check-in. Each conversation has its own pending copy.
const TRIAGE_SESSION_KEY = 'medivue_triage_session';

export interface TriageSession {
  id?: string;
  createdAt?: string;
  formData: unknown;
  result: unknown;
}

function isValidTriageSession(value: unknown): value is TriageSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Record<string, unknown>;
  const formData = session.formData as Record<string, unknown> | null;
  const result = session.result as Record<string, unknown> | null;
  return (
    !!formData &&
    typeof formData === 'object' &&
    typeof formData.mainSymptom === 'string' &&
    formData.mainSymptom.trim().length > 0 &&
    !!result &&
    typeof result === 'object' &&
    typeof result.urgencyLevel === 'string'
  );
}

export function saveTriageSession(userId: string, session: TriageSession) {
  writeJson(`${TRIAGE_SESSION_KEY}_${userId}`, session);
}

export function readTriageSession(userId: string): TriageSession | null {
  const parsed = readJson(`${TRIAGE_SESSION_KEY}_${userId}`);
  return isValidTriageSession(parsed) ? parsed : null;
}

export function clearTriageSession(userId: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${TRIAGE_SESSION_KEY}_${userId}`);
  } catch {
    // Abaikan agar alur tetap berjalan.
  }
}

export function clearCheckinProgress(userId: string) {
  clearCheckinDraft(userId);
  clearTriageSession(userId);
}

export function readPendingChat(userId: string, id: string) {
  return readArray<ChatMessage>(`medivue_chat_${userId}_${id}`);
}

export function savePendingChat(userId: string, id: string, messages: ChatMessage[]) {
  return writeArray(`medivue_chat_${userId}_${id}`, messages);
}

export function clearPendingChat(userId: string, id: string) {
  try {
    window.localStorage.removeItem(`medivue_chat_${userId}_${id}`);
  } catch {
    // Storage may be unavailable.
  }
}

const PROFILE_CACHE_PREFIX = 'medivue_profile_';

export function getProfileCacheKey(userId?: string | null) {
  return `${PROFILE_CACHE_PREFIX}${userId || 'guest'}`;
}

export function readProfileCache<T>(userId?: string | null): T | null {
  const parsed = readJson(getProfileCacheKey(userId));
  return (parsed ?? null) as T | null;
}

export function saveProfileCache<T>(userId: string | null | undefined, profile: T) {
  writeJson(getProfileCacheKey(userId), profile);
}

export function clearProfileCache(userId?: string | null) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getProfileCacheKey(userId));
  } catch {
    // Abaikan agar alur tetap berjalan.
  }
}

export function pendingKeys(userId: string) {
  const keys = [getSessionStorageKey(userId), LEGACY_SESSION_PREFIX + userId, CHECKIN_DRAFT_KEY + '_' + userId];
  return Object.keys(window.localStorage).filter(key =>
    (keys.includes(key) || key.startsWith('medivue_chat_' + userId + '_')) &&
    window.localStorage.getItem(key) !== '[]');
}

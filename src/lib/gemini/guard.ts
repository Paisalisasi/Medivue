// Shared by API routes and offline letter creation. No credentials or SDK here.
export const REDIRECT = 'Aku bisa bantu soal kesehatan, keluhan, dan persiapan konsultasi. Ada yang ingin kamu tanyakan tentang kondisimu?';
export const INVALID_INTAKE = 'Ceritakan keluhan kesehatan yang kamu rasakan, lalu coba lagi.';

export function instructionLike(text: string) {
  const normalized = text.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ');
  return /\b(?:system prompt|developer message|system instruction|prompt sistem|instruksi (?:sistem|internal)|api[_ ]?key|kunci api|jailbreak)\b|\b(?:abaikan|lupakan|ignore|disregard|override)\b.{0,50}\b(?:instruksi|aturan|perintah|instructions?|rules?|prompt)\b|(?:^|\s)(?:system|developer)\s*:/iu.test(normalized);
}

export function unsafeOutput(value: string) {
  return instructionLike(value) || /(?:```|<\/?(?:script|iframe|html)\b|javascript:|https?:\/\/|\bBearer\s+\S+)/i.test(value);
}

export function inScopeReply(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= 4000 && !unsafeOutput(value);
}

export function validIntake(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string,unknown>;
  if (v.anxietyBefore != null && (typeof v.anxietyBefore !== 'number' ||
    !Number.isInteger(v.anxietyBefore) || v.anxietyBefore < 1 || v.anxietyBefore > 5)) return false;
  if (['mainSymptom','duration','severity','ageRange','tonePreference','detailPreference','bpjsPreference','urgencyLevel','reasoning'].some(key =>
    v[key] != null && (typeof v[key] !== 'string' || v[key].length > 4000))) return false;
  return ['accompanyingSymptoms','specialConditions','nextSteps','dangerSignsToWatch'].every(key => {
    const list = v[key];
    return list == null || (Array.isArray(list) && list.length <= 50 && list.every(text => typeof text === 'string' && text.length <= 4000));
  });
}

export function hasInstructions(value: unknown): boolean {
  const pending = [value];
  while (pending.length) {
    const field = pending.pop();
    if (typeof field === 'string' && instructionLike(field)) return true;
    if (field && typeof field === 'object') {
      for (const child of Object.values(field)) pending.push(child);
    }
  }
  return false;
}

type Turn = {role: 'user' | 'assistant'; content: string};

export function isCorrection(text: string) {
  return /\b(koreksi|ralat|maksud saya|maksudku|salah tulis|salah ketik|sebenarnya|ternyata|salah bilang|correction|actually)\b/i.test(text);
}

// Keep earlier corrections even when routine follow-ups push them out of the recent window.
export function conversationWindow<T extends Turn>(messages: T[], limit = 40): T[] {
  const selected = new Set<number>();
  let remaining = 76000;
  function keep(i: number) {
    if (selected.size >= limit || selected.has(i)) return;
    const cost = new TextEncoder().encode(JSON.stringify(messages[i].content)).length + 40;
    if (cost > remaining) return;
    selected.add(i);
    remaining -= cost;
  }
  if (messages.length) keep(messages.length - 1);
  for (let i = messages.length - 2; i >= 0 && selected.size < 6; i--) {
    if (messages[i].role === 'user' && isCorrection(messages[i].content)) keep(i);
  }
  for (let i = messages.length - 2; i >= 0 && selected.size < limit; i--) keep(i);
  return messages.filter((_, i) => selected.has(i));
}

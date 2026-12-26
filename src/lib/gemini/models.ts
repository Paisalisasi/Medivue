import { GEMINI_MODEL } from './config';

/**
 * Daftar model yang dicoba berurutan.
 *
 * Model utama bisa dioverride lewat GEMINI_MODEL. Sisanya adalah cadangan saat
 * model utama sedang penuh (503/429) atau tidak tersedia untuk API key ini (404).
 */
export const GEMINI_MODEL_CHAIN: string[] = Array.from(
  new Set([
    GEMINI_MODEL,
    GEMINI_MODEL === 'gemini-3.1-flash-lite' ? 'gemini-3.6-flash' : 'gemini-3.1-flash-lite',
  ])
);

export class IncompleteModelResponse extends Error {}

export function parseModelJson(result: {
  text?: string;
  candidates?: {finishReason?: string}[];
  promptFeedback?: {blockReason?: string};
}) {
  const reason = result.candidates?.[0]?.finishReason;
  if (result.promptFeedback?.blockReason || (reason && !['STOP','MAX_TOKENS'].includes(reason))) {
    throw new Error('Model response withheld');
  }
  if (reason === 'MAX_TOKENS') throw new IncompleteModelResponse();
  try {
    return JSON.parse(result.text ?? '');
  } catch {
    throw new IncompleteModelResponse();
  }
}

function statusOf(error: unknown) {
  if (!error || typeof error !== 'object') return 0;
  const e = error as {status?: unknown; code?: unknown; message?: string};
  return Number(e.status) || Number(e.code) ||
    Number(e.message?.match(/"code"\s*:\s*(\d{3})/)?.[1]) || 0;
}

export function isRetryableModelError(error: unknown): boolean {
  if (error instanceof IncompleteModelResponse) return true;
  const status = statusOf(error);
  if (status) return [404,408,429,500,502,503,504].includes(status);
  const message = error instanceof Error ? error.name + ' ' + error.message : String(error);
  return /UNAVAILABLE|high demand|overloaded|timeout|timed out|fetch failed|network|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|socket hang up|other side closed|terminated|NOT_FOUND|no longer available|RESOURCE_EXHAUSTED|rate limit/i.test(message);
}

// Some SDK operations may settle after the HTTP request has already been cancelled.
export function untilAborted<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    Promise.resolve().then(work).then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', abort));
  });
}

// Process-local availability only. Never retain prompts, users or model replies.
const coolingUntil = new Map<string, number>();

function pause(signal: AbortSignal, ms: number) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, {once:true});
  });
}

export async function withModelFallback<T>(
  signal: AbortSignal,
  run: (model: string, attemptSignal: AbortSignal) => Promise<T>,
  attemptMs = 7500,
): Promise<T> {
  signal.throwIfAborted();
  const now = Date.now();
  const order = [...GEMINI_MODEL_CHAIN].sort((a,b) =>
    Math.max(0,(coolingUntil.get(a) ?? 0)-now) - Math.max(0,(coolingUntil.get(b) ?? 0)-now));
  let lastError: unknown;
  let retry: string | undefined;
  // One extra attempt for a transient failure, within the caller's overall deadline.
  for (let index = 0; index <= order.length; index++) {
    const model = order[index] ?? retry;
    if (!model) break;
    if (index === order.length) await pause(signal, 350 + Math.random()*400);
    signal.throwIfAborted();
    const controller = new AbortController();
    const attempt = AbortSignal.any([signal, controller.signal]);
    const timer = setTimeout(() => controller.abort(new Error('Model timeout')), attemptMs);
    const start = Date.now();
    try {
      const value = await untilAborted(attempt, () => run(model, attempt));
      coolingUntil.delete(model);
      return value;
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      const status = statusOf(error);
      if (!isRetryableModelError(error)) {
        // Never log raw provider messages, credentials or user input.
        if (status) {
          const message = error instanceof Error ? error.message : '';
          const reasons = message.match(/\b(API_KEY_INVALID|API_KEY_EXPIRED|API_KEY_SERVICE_BLOCKED|API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_IP_ADDRESS_BLOCKED|SERVICE_DISABLED|BILLING_DISABLED|PERMISSION_DENIED|UNAUTHENTICATED|INVALID_ARGUMENT|FAILED_PRECONDITION)\b/g);
          console.warn('Gemini request rejected', {status, reason: reasons?.at(-1) ?? 'unknown'});
        }
        throw error;
      }
      lastError = error;
      const limited = status === 429 || status === 404;
      // Prefer the model that actually returned data over a timed-out peer.
      if (error instanceof IncompleteModelResponse) {
        retry = model;
      } else {
        coolingUntil.set(model, Date.now() + (limited ? 60_000 : 15_000));
        if (!limited) retry ??= model;
      }
      console.warn('Gemini attempt failed', {
        model, status: status || (attempt.aborted ? 'timeout' : error instanceof IncompleteModelResponse ? 'incomplete' : 'network'),
        elapsedMs: Date.now()-start,
      });
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

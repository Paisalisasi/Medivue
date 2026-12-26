import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { IDLE_MS } from './idle';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import {
  AUTH_CALLBACK_PATH,
  isValidJwtShape,
  isValidRefreshToken,
  sanitizeRedirectPath,
  type AllowedRedirectPath,
} from './security';

export const OAUTH_TX_COOKIE = 'mv_oauth_tx';
export const ACCESS_TOKEN_COOKIE = 'mv_at_v2';
export const REFRESH_TOKEN_COOKIE = 'mv_rt_v2';
export const OAUTH_FLASH_COOKIE = 'mv_oauth_flash';

const OAUTH_TX_MAX_AGE_SECONDS = 600; // 10 menit
const SESSION_SECONDS = IDLE_MS / 1000;
const PKCE_CODE_PATTERN = /^[A-Za-z0-9._~-]{16,512}$/;
const IP_PATTERN = /^[a-fA-F0-9:.]{3,45}$/;
const MAX_RATE_BUCKETS = 10_000;

export interface OAuthTransaction {
  verifier: string;
  nonce: string;
  redirectPath: AllowedRedirectPath | '/auth/reset';
  purpose: 'oauth' | 'recovery';
  createdAt: number;
}

export interface SupabaseAuthSession {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  token_type?: string;
  user: User;
}

export const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
} as const;

export function getSupabaseAuthConfig(): { url: string; anonKey: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anonKey) return null;
  try {
    const parsed = new URL(url);
    const local =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
      return null;
    }
    return { url: parsed.origin, anonKey };
  } catch {
    return null;
  }
}

export function resolveAppOrigin(request: Request): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      const local =
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '[::1]';
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && local)) {
        return parsed.origin;
      }
    } catch {
      // Abaikan nilai invalid, fallback ke origin request.
    }
  }
  return new URL(request.url).origin;
}

export function shouldUseSecureCookies(request: Request): boolean {
  const parsed = new URL(request.url);
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  if (parsed.protocol === 'https:' || forwardedProto === 'https') {
    return true;
  }
  const local =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '[::1]';
  return process.env.NODE_ENV === 'production' && !local;
}

/**
 * Validasi CSRF berbasis Same-Origin untuk endpoint mutasi (POST).
 * Menolak request lintas situs dan request tanpa sinyal origin yang valid.
 */
export function verifySameOrigin(request: Request): boolean {
  const fetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
    return false;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    // Untuk endpoint mutasi browser, Origin atau Sec-Fetch-Site same-origin diharapkan.
    // Menolak request tanpa sinyal origin untuk mengurangi CSRF/scripted abuse.
    return fetchSite === 'same-origin' || fetchSite === 'same-site';
  }

  try {
    const originUrl = new URL(origin).origin;
    const expectedOrigin = resolveAppOrigin(request);
    const requestOrigin = new URL(request.url).origin;
    return originUrl === expectedOrigin || originUrl === requestOrigin;
  } catch {
    return false;
  }
}

/**
 * Membaca body JSON secara aman: wajib Content-Type application/json,
 * membatasi ukuran byte aktual (tidak hanya mengandalkan header Content-Length),
 * dan memastikan hasil berupa object biasa.
 */
export async function readSafeJsonBody(
  request: Request,
  maxBytes = 4096
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.startsWith('application/json')) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Format permintaan harus berupa JSON.' },
        { status: 415, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Ukuran data terlalu besar.' },
        { status: 413, headers: NO_STORE_HEADERS }
      ),
    };
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Data permintaan tidak dapat dibaca.' },
        { status: 400, headers: NO_STORE_HEADERS }
      ),
    };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Ukuran data terlalu besar.' },
        { status: 413, headers: NO_STORE_HEADERS }
      ),
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Data permintaan tidak valid.' },
          { status: 400, headers: NO_STORE_HEADERS }
        ),
      };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Data permintaan tidak valid.' },
        { status: 400, headers: NO_STORE_HEADERS }
      ),
    };
  }
}

/**
 * Hash satu arah untuk kunci rate-limit/lockout email agar email mentah tidak disimpan di memori.
 */
export function hashRateLimitKey(value: string): string {
  return createHash('sha256').update(value.trim().toLowerCase()).digest('hex').slice(0, 24);
}

/**
 * Membuat pasangan PKCE (RFC 7636) menggunakan CSPRNG Node.js.
 */
export function createPkcePair(): { verifier: string; challenge: string; nonce: string } {
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const nonce = randomBytes(24).toString('base64url');
  return { verifier, challenge, nonce };
}

export function isValidAuthCode(code: string | null | undefined): code is string {
  return typeof code === 'string' && PKCE_CODE_PATTERN.test(code);
}

function encodeTransaction(tx: OAuthTransaction): string {
  return Buffer.from(JSON.stringify(tx), 'utf8').toString('base64url');
}

export function parseOAuthTransaction(raw: string | undefined): OAuthTransaction | null {
  if (!raw || raw.length > 2048) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<OAuthTransaction>;
    if (
      typeof parsed.verifier !== 'string' ||
      !PKCE_CODE_PATTERN.test(parsed.verifier) ||
      typeof parsed.nonce !== 'string' ||
      parsed.nonce.length < 16 ||
      typeof parsed.createdAt !== 'number' ||
      !Number.isFinite(parsed.createdAt)
    ) {
      return null;
    }

    const ageMs = Date.now() - parsed.createdAt;
    if (ageMs < 0 || ageMs > OAUTH_TX_MAX_AGE_SECONDS * 1000) {
      return null;
    }

    const purpose = parsed.purpose === 'recovery' ? 'recovery' : 'oauth';
    const redirectPath =
      purpose === 'recovery' ? '/auth/reset' : sanitizeRedirectPath(parsed.redirectPath);

    return {
      verifier: parsed.verifier,
      nonce: parsed.nonce,
      redirectPath,
      purpose,
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export function setOAuthTransactionCookie(
  response: NextResponse,
  request: Request,
  tx: OAuthTransaction
) {
  response.cookies.set(OAUTH_TX_COOKIE, encodeTransaction(tx), {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookies(request),
    path: AUTH_CALLBACK_PATH,
    maxAge: OAUTH_TX_MAX_AGE_SECONDS,
  });
}

export function clearOAuthTransactionCookie(response: NextResponse, request: Request) {
  response.cookies.set(OAUTH_TX_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookies(request),
    path: AUTH_CALLBACK_PATH,
    maxAge: 0,
  });
}

export function setSessionCookies(
  response: NextResponse,
  request: Request,
  session: { access_token: string; refresh_token: string; expires_in?: number }
) {
  const secure = shouldUseSecureCookies(request);
  response.cookies.set(ACCESS_TOKEN_COOKIE, session.access_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_SECONDS,
  });

  response.cookies.set(REFRESH_TOKEN_COOKIE, session.refresh_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_SECONDS,
  });
}

export function setOAuthFlashCookie(response: NextResponse, request: Request) {
  response.cookies.set(OAUTH_FLASH_COOKIE, '1', {
    httpOnly: false,
    sameSite: 'lax',
    secure: shouldUseSecureCookies(request),
    path: '/',
    maxAge: 30,
  });
}

export function clearSessionCookies(response: NextResponse, request: Request) {
  const secure = shouldUseSecureCookies(request);
  const expired = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure,
    path: '/',
    maxAge: 0,
  };
  response.cookies.set('mv_at', '', expired);
  response.cookies.set('mv_rt', '', expired);
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', expired);
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', expired);
  response.cookies.set(OAUTH_FLASH_COOKIE, '', {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 0,
  });
}

export async function readSessionCookies(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const store = await cookies();
  const rawAt = store.get(ACCESS_TOKEN_COOKIE)?.value;
  const rawRt = store.get(REFRESH_TOKEN_COOKIE)?.value;
  return {
    accessToken: isValidJwtShape(rawAt) ? rawAt : null,
    refreshToken: isValidRefreshToken(rawRt) ? rawRt : null,
  };
}

export function computeExpiresAt(session: {
  expires_at?: number;
  expires_in?: number;
}): number {
  if (typeof session.expires_at === 'number' && Number.isFinite(session.expires_at)) {
    return session.expires_at;
  }
  const ttl = typeof session.expires_in === 'number' && session.expires_in > 0 ? session.expires_in : 3600;
  return Math.floor(Date.now() / 1000) + ttl;
}

export function isJwtNearExpiry(token: string, bufferSeconds = 60): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      exp?: unknown;
    };
    if (typeof payload.exp !== 'number') return true;
    return payload.exp - Math.floor(Date.now() / 1000) <= bufferSeconds;
  } catch {
    return true;
  }
}

export function getJwtExpiresAt(token: string): number {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return Math.floor(Date.now() / 1000) + 300;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      exp?: unknown;
    };
    return typeof payload.exp === 'number' ? payload.exp : Math.floor(Date.now() / 1000) + 300;
  } catch {
    return Math.floor(Date.now() / 1000) + 300;
  }
}

export function isVerifiedUser(user: User | null | undefined): boolean {
  if (!user) return false;
  if (typeof user.email_confirmed_at === 'string' && user.email_confirmed_at.length > 0) {
    return true;
  }
  const metaVerified = user.user_metadata?.email_verified;
  return metaVerified === true;
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Ekstraksi IP klien yang tervalidasi untuk rate limit / lockout.
 */
export function getClientIp(request: Request): string {
  const candidates = [
    request.headers.get('cf-connecting-ip')?.trim(),
    request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim(),
    request.headers.get('x-real-ip')?.trim(),
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
  ];

  for (const candidate of candidates) {
    if (candidate && IP_PATTERN.test(candidate)) {
      return candidate.toLowerCase();
    }
  }
  // Fallback: bucket terpisah berbasis fingerprint ringan agar klien tanpa IP valid
  // tidak berbagi kuota "unknown" global (yang bisa dipakai bypass/DOS).
  const ua = (request.headers.get('user-agent') ?? '').slice(0, 160);
  const accept = (request.headers.get('accept-language') ?? '').slice(0, 60);
  return `unknown:${hashRateLimitKey(`${ua}|${accept}`)}`;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateLimitBuckets = new Map<string, RateBucket>();
const loginFailureBuckets = new Map<string, RateBucket>();

function pruneMap(map: Map<string, RateBucket>, now: number) {
  if (map.size <= MAX_RATE_BUCKETS) return;
  for (const [key, entry] of map) {
    if (entry.resetAt <= now) map.delete(key);
  }
  // Jika masih penuh karena banjir permintaan serentak, buang entri tertua (FIFO).
  while (map.size > MAX_RATE_BUCKETS) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

/**
 * Rate limiter sliding window per-proses (bounded memory) untuk endpoint autentikasi & API.
 */
export function checkAuthRateLimit(
  bucket: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  pruneMap(rateLimitBuckets, now);

  const existing = rateLimitBuckets.get(bucket);
  if (!existing || existing.resetAt <= now) {
    rateLimitBuckets.set(bucket, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000; // 15 menit
const MAX_ACCOUNT_FAILURES = 5;
const MAX_IP_FAILURES = 8;

function checkFailureBucket(key: string, maxFailures: number, now: number): number {
  const entry = loginFailureBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (entry) loginFailureBuckets.delete(key);
    return 0;
  }
  if (entry.count >= maxFailures) {
    return Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  }
  return 0;
}

function incrementFailureBucket(key: string, now: number) {
  const entry = loginFailureBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    loginFailureBuckets.set(key, { count: 1, resetAt: now + LOGIN_FAILURE_WINDOW_MS });
    return;
  }
  entry.count += 1;
  entry.resetAt = now + LOGIN_FAILURE_WINDOW_MS;
}

/**
 * Memeriksa apakah IP atau pasangan IP+email sedang dikunci sementara akibat gagal login berulang.
 */
export function getLoginLockoutSeconds(ip: string, email: string): number {
  const now = Date.now();
  pruneMap(loginFailureBuckets, now);
  const ipKey = `fail:ip:${ip}`;
  const acctKey = `fail:acct:${ip}:${hashRateLimitKey(email)}`;

  return Math.max(
    checkFailureBucket(ipKey, MAX_IP_FAILURES, now),
    checkFailureBucket(acctKey, MAX_ACCOUNT_FAILURES, now)
  );
}

export function recordLoginFailure(ip: string, email: string) {
  const now = Date.now();
  pruneMap(loginFailureBuckets, now);
  incrementFailureBucket(`fail:ip:${ip}`, now);
  incrementFailureBucket(`fail:acct:${ip}:${hashRateLimitKey(email)}`, now);
}

export function clearLoginFailures(ip: string, email: string) {
  loginFailureBuckets.delete(`fail:acct:${ip}:${hashRateLimitKey(email)}`);
}

export function getRemainingLoginAttempts(ip: string, email: string): number {
  const now = Date.now();
  pruneMap(loginFailureBuckets, now);
  const ipEntry = loginFailureBuckets.get(`fail:ip:${ip}`);
  const acctEntry = loginFailureBuckets.get(`fail:acct:${ip}:${hashRateLimitKey(email)}`);
  const ipRemaining =
    ipEntry && ipEntry.resetAt > now ? Math.max(0, MAX_IP_FAILURES - ipEntry.count) : MAX_IP_FAILURES;
  const acctRemaining =
    acctEntry && acctEntry.resetAt > now
      ? Math.max(0, MAX_ACCOUNT_FAILURES - acctEntry.count)
      : MAX_ACCOUNT_FAILURES;
  return Math.min(ipRemaining, acctRemaining);
}

export function rateLimitedResponse(message: string, retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: {
        ...NO_STORE_HEADERS,
        'Retry-After': String(Math.max(1, retryAfterSeconds)),
      },
    }
  );
}

export function extractAuthErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const record = payload as Record<string, unknown>;
  const msg =
    (typeof record.msg === 'string' && record.msg) ||
    (typeof record.message === 'string' && record.message) ||
    (typeof record.error_description === 'string' && record.error_description) ||
    (typeof record.error === 'string' && record.error) ||
    '';
  return msg.trim() || fallback;
}

// Only display known, localized errors. Provider messages are for internal use.
export function publicAuthError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object' || !('code' in payload)) return fallback;
  switch (payload.code) {
    case 'same_password':
      return 'Gunakan kata sandi yang berbeda dari sebelumnya.';
    case 'weak_password':
      return 'Pilih kata sandi yang lebih kuat dan sulit ditebak.';
    case 'email_address_invalid':
      return 'Periksa kembali alamat email yang kamu masukkan.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.';
    default:
      return fallback;
  }
}

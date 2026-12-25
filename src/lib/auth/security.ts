export const ALLOWED_REDIRECT_PATHS = ['/dashboard', '/checkin', '/diary', '/history', '/letters', '/profile'] as const;
export type AllowedRedirectPath = (typeof ALLOWED_REDIRECT_PATHS)[number];

export const AUTH_CALLBACK_PATH = '/auth/callback';

export const OAUTH_ERROR_MESSAGES = {
  access_denied: 'Login dengan Google dibatalkan. Silakan coba lagi jika ingin melanjutkan.',
  session_expired: 'Sesi login Google kedaluwarsa atau tidak berasal dari tab ini. Silakan mulai ulang.',
  invalid_callback: 'Respons otorisasi tidak valid. Silakan coba masuk kembali.',
  email_unverified: 'Akun Google ini belum memiliki alamat email yang terverifikasi.',
  rate_limited: 'Terlalu banyak percobaan login. Tunggu sebentar lalu coba lagi.',
  provider_disabled: 'Login Google belum diaktifkan pada layanan autentikasi.',
  server_config: 'Konfigurasi autentikasi belum lengkap di server.',
  exchange_failed: 'Gagal memverifikasi otorisasi dengan Google. Silakan coba lagi.',
  oauth_failed: 'Login dengan Google tidak dapat diselesaikan. Silakan coba lagi.',
} as const;

export type OAuthErrorCode = keyof typeof OAUTH_ERROR_MESSAGES;

export function hasControlChars(value: string, allowNewlines = false): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (allowNewlines && (code === 0x09 || code === 0x0a || code === 0x0d)) {
      continue;
    }
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function hasUnsafePathChars(value: string): boolean {
  return hasControlChars(value) || value.includes('\\') || value.includes('?') || value.includes('#');
}

/**
 * Validasi redirect path menggunakan allowlist ketat untuk mencegah Open Redirect.
 * Menolak URL absolut, protocol-relative (`//`), backslash, karakter kontrol, query, dan hash.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback: AllowedRedirectPath = '/dashboard'
): AllowedRedirectPath {
  if (typeof raw !== 'string') return fallback;
  if (raw.length === 0 || raw.length > 64) return fallback;
  if (hasUnsafePathChars(raw) || raw.startsWith('//')) return fallback;

  return (ALLOWED_REDIRECT_PATHS as readonly string[]).includes(raw)
    ? (raw as AllowedRedirectPath)
    : fallback;
}

/**
 * Memetakan kode error dari URL callback ke pesan statis yang aman.
 * Tidak pernah menampilkan teks mentah dari parameter URL (anti-phishing / anti-reflection).
 */
export function getOAuthErrorMessage(code: string | null | undefined): string | null {
  if (!code || !Object.prototype.hasOwnProperty.call(OAUTH_ERROR_MESSAGES, code)) {
    return null;
  }
  return OAUTH_ERROR_MESSAGES[code as OAuthErrorCode];
}

export function mapProviderErrorCode(rawError: string | null | undefined): OAuthErrorCode {
  const normalized = (rawError ?? '').trim().toLowerCase();
  if (normalized === 'access_denied' || normalized === 'consent_required') {
    return 'access_denied';
  }
  if (normalized === 'unsupported_provider' || normalized === 'provider_disabled') {
    return 'provider_disabled';
  }
  if (normalized === 'over_request_rate_limit' || normalized === 'rate_limit') {
    return 'rate_limited';
  }
  if (normalized === 'invalid_request' || normalized === 'invalid_grant') {
    return 'invalid_callback';
  }
  return 'oauth_failed';
}

function isLocalhostHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/**
 * Memastikan URL otorisasi Supabase benar-benar menuju origin proyek Supabase yang dikonfigurasi.
 */
export function isTrustedSupabaseAuthorizeUrl(urlString: string, expectedSupabaseUrl: string): boolean {
  try {
    const target = new URL(urlString);
    const expected = new URL(expectedSupabaseUrl);
    const validProtocol =
      target.protocol === 'https:' ||
      (target.protocol === 'http:' && isLocalhostHostname(target.hostname));

    return (
      validProtocol &&
      target.origin === expected.origin &&
      target.pathname === '/auth/v1/authorize'
    );
  } catch {
    return false;
  }
}

/**
 * Validasi email ketat: menolak karakter kontrol, spasi, pola injeksi (`'`, `"`, `;`, `\`),
 * titik berurutan, dan domain tidak valid.
 */
export function isValidEmail(value: string): boolean {
  if (typeof value !== 'string') return false;
  if (value.length < 5 || value.length > 254) return false;
  if (hasControlChars(value)) return false;
  if (/[\s'";\\<>]/.test(value)) return false;

  const atIndex = value.indexOf('@');
  if (atIndex <= 0 || atIndex !== value.lastIndexOf('@')) return false;

  const local = value.slice(0, atIndex);
  const domain = value.slice(atIndex + 1);

  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (domain.length < 3 || domain.length > 253 || domain.includes('..')) {
    return false;
  }
  if (!/^[a-zA-Z0-9._+-]+$/.test(local)) return false;

  const labels = domain.split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (!label || label.length > 63 || !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label)) {
      return false;
    }
  }
  const tld = labels[labels.length - 1];
  return /^[a-zA-Z]{2,24}$/.test(tld);
}

/**
 * Validasi kata sandi dasar: menolak karakter kontrol/null-byte serta membatasi panjang.
 * Login memakai `minLength = 1` agar akun lama tetap kompatibel.
 */
export function isValidPasswordInput(value: string, minLength = 8): boolean {
  if (typeof value !== 'string') return false;
  if (value.length < minLength || value.length > 256) return false;
  if (hasControlChars(value)) return false;
  return value.trim().length > 0;
}

/**
 * Deteksi pola injeksi umum (SQL/NoSQL/command) sebagai pertahanan berlapis.
 * Dibuat konservatif agar tidak memblokir password/email normal yang sah.
 */
export function hasSuspiciousInjectionPattern(value: string): boolean {
  if (typeof value !== 'string' || value.length === 0) return false;
  // Pola SQLi/NoSQLi/command-injection yang tidak wajar untuk field auth.
  const patterns = [
    /(\b)(union\s+all\s+select|union\s+select|select\s+[\s\S]{0,40}\sfrom|insert\s+into|update\s+[\w"`]+\s+set|delete\s+from|drop\s+(table|database|schema)|alter\s+table|exec(?:ute)?\s*\()\b/i,
    /(?:['"]\s*(?:or|and)\s+['"]?\w+['"]?\s*=\s*['"]?\w+)|(?:\b(?:or|and)\b\s+\d+\s*=\s*\d+\b)/i,
    /(--\s|;--|\/\*|\*\/)/,
    /(\$where|\$ne|\$gt|\$lt|\$regex|\$nin|\$exists)\s*[:{]/i,
    /[;&|`]\s*(?:cat|ls|dir|whoami|curl|wget|powershell|cmd\.exe|bash|sh)\b/i,
  ];
  return value.includes('\0') || patterns.some((re) => re.test(value));
}

/**
 * Sanitasi nama tampilan profil: menolak karakter kontrol, tag HTML `<`/`>`, dan membatasi panjang.
 */
export function sanitizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return null;
  if (hasControlChars(trimmed) || /[<>]/.test(trimmed)) return null;
  return trimmed;
}

export function isValidJwtShape(token: string | null | undefined): token is string {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) return false;
  if (hasControlChars(token)) return false;
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
}

export function isValidRefreshToken(token: string | null | undefined): token is string {
  if (typeof token !== 'string' || token.length < 8 || token.length > 256) return false;
  if (hasControlChars(token)) return false;
  return /^[A-Za-z0-9._~-]+$/.test(token);
}

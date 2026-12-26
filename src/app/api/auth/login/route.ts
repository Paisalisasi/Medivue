import { NextResponse } from 'next/server';
import { hasSuspiciousInjectionPattern, isValidEmail, isValidPasswordInput } from '@/lib/auth/security';
import {
  NO_STORE_HEADERS,
  checkAuthRateLimit,
  clearLoginFailures,
  computeExpiresAt,
  extractAuthErrorMessage,
  getClientIp,
  getLoginLockoutSeconds,
  getRemainingLoginAttempts,
  getSupabaseAuthConfig,
  rateLimitedResponse,
  readSafeJsonBody,
  recordLoginFailure,
  setSessionCookies,
  verifySameOrigin,
  type SupabaseAuthSession,
} from '@/lib/auth/serverAuth';

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: 'Permintaan lintas situs ditolak.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rateLimit = checkAuthRateLimit(`login:${clientIp}`, 8, 60_000);
  if (!rateLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak percobaan masuk dari perangkat ini. Tunggu sebentar lalu coba lagi.',
      rateLimit.retryAfterSeconds
    );
  }

  const config = getSupabaseAuthConfig();
  if (!config) {
    return NextResponse.json(
      { error: 'Layanan akun sedang tidak tersedia. Coba lagi nanti.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readSafeJsonBody(request, 2048);
  if (!parsed.ok) return parsed.response;

  const email = typeof parsed.data.email === 'string' ? parsed.data.email.trim().toLowerCase() : '';
  const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';

  if (!isValidEmail(email) || !isValidPasswordInput(password, 1)) {
    return NextResponse.json(
      { error: 'Mohon isi email dan kata sandi yang valid.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // Pertahanan berlapis: tolak pola injeksi yang jelas sebelum menyentuh layanan auth.
  if (hasSuspiciousInjectionPattern(email) || hasSuspiciousInjectionPattern(password)) {
    recordLoginFailure(clientIp, email || 'invalid');
    return NextResponse.json(
      { error: 'Input mengandung karakter/pola yang tidak diizinkan.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const lockoutSeconds = getLoginLockoutSeconds(clientIp, email);
  if (lockoutSeconds > 0) {
    return rateLimitedResponse(
      'Terlalu banyak percobaan login gagal. Coba lagi beberapa menit lagi.',
      lockoutSeconds
    );
  }

  try {
    const authRes = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    const payload: unknown = await authRes.json().catch(() => null);
    if (!authRes.ok) {
      const rawMessage = extractAuthErrorMessage(payload, '').toLowerCase();
      // Bedakan hanya email belum terkonfirmasi; selain itu kembalikan pesan generik (anti-enumerasi).
      if (rawMessage.includes('email not confirmed')) {
        return NextResponse.json(
          { error: 'Email not confirmed' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      recordLoginFailure(clientIp, email);
      const nextLockout = getLoginLockoutSeconds(clientIp, email);
      if (nextLockout > 0) {
        return rateLimitedResponse(
          'Terlalu banyak percobaan login gagal. Coba lagi beberapa menit lagi.',
          nextLockout
        );
      }

      const remaining = getRemainingLoginAttempts(clientIp, email);
      const attemptHint =
        remaining > 0
          ? ` Sisa percobaan: ${remaining} kali.`
          : ' Ini percobaan terakhir sebelum akses masuk dikunci sementara.';
      return NextResponse.json(
        { error: `Email atau kata sandi salah.${attemptHint}` },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const session = payload as Partial<SupabaseAuthSession>;
    if (
      typeof session.access_token !== 'string' ||
      typeof session.refresh_token !== 'string' ||
      !session.user?.id
    ) {
      return NextResponse.json(
        { error: 'Respons autentikasi tidak lengkap.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    clearLoginFailures(clientIp, email);

    const response = NextResponse.json(
      {
        user: session.user,
        accessToken: session.access_token,
        expiresAt: computeExpiresAt(session),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    setSessionCookies(response, request, {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Layanan masuk sedang tidak tersedia.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

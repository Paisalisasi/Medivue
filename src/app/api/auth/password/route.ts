import { NextResponse } from 'next/server';
import { hasSuspiciousInjectionPattern, isValidPasswordInput } from '@/lib/auth/security';
import {
  NO_STORE_HEADERS,
  checkAuthRateLimit,
  extractAuthErrorMessage,
  getClientIp,
  getSupabaseAuthConfig,
  hashRateLimitKey,
  rateLimitedResponse,
  readSafeJsonBody,
  readSessionCookies,
  verifySameOrigin,
} from '@/lib/auth/serverAuth';

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: 'Permintaan lintas situs ditolak.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const ipLimit = checkAuthRateLimit(`password:ip:${clientIp}`, 5, 15 * 60_000);
  if (!ipLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak percobaan ubah kata sandi. Tunggu beberapa menit lalu coba lagi.',
      ipLimit.retryAfterSeconds
    );
  }

  const config = getSupabaseAuthConfig();
  if (!config) {
    return NextResponse.json(
      { error: 'Konfigurasi autentikasi belum lengkap.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const { accessToken } = await readSessionCookies();
  if (!accessToken) {
    return NextResponse.json(
      { error: 'Sesi pemulihan tidak valid atau kedaluwarsa.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const tokenLimit = checkAuthRateLimit(
    `password:tok:${hashRateLimitKey(accessToken)}`,
    5,
    15 * 60_000
  );
  if (!tokenLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak percobaan ubah kata sandi. Coba lagi sebentar.',
      tokenLimit.retryAfterSeconds
    );
  }

  const parsed = await readSafeJsonBody(request, 1024);
  if (!parsed.ok) return parsed.response;

  const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';
  if (!isValidPasswordInput(password, 8) || hasSuspiciousInjectionPattern(password)) {
    return NextResponse.json(
      { error: 'Kata sandi minimal 8 karakter dan tidak boleh berisi karakter kontrol.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const updateRes = await fetch(`${config.url}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    const payload: unknown = await updateRes.json().catch(() => null);
    if (!updateRes.ok) {
      return NextResponse.json(
        { error: extractAuthErrorMessage(payload, 'Gagal memperbarui kata sandi.') },
        {
          status: updateRes.status >= 400 && updateRes.status < 500 ? updateRes.status : 400,
          headers: NO_STORE_HEADERS,
        }
      );
    }

    // Cabut seluruh sesi di perangkat lain setelah kata sandi berubah.
    await fetch(`${config.url}/auth/v1/logout?scope=others`, {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(6_000),
    }).catch(() => undefined);

    return NextResponse.json({ success: true }, { status: 200, headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memperbarui kata sandi.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

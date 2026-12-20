import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { sanitizeDisplayName } from '@/lib/auth/security';
import {
  NO_STORE_HEADERS,
  checkAuthRateLimit,
  extractAuthErrorMessage,
  getClientIp,
  getSupabaseAuthConfig,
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
  const ipLimit = checkAuthRateLimit(`profile:ip:${clientIp}`, 15, 60_000);
  if (!ipLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak pembaruan profil. Tunggu sebentar lalu coba lagi.',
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
      { error: 'Silakan login kembali.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readSafeJsonBody(request, 1024);
  if (!parsed.ok) return parsed.response;

  const displayName = sanitizeDisplayName(parsed.data.displayName);
  if (!displayName) {
    return NextResponse.json(
      { error: 'Nama tampilan harus antara 1 hingga 80 karakter yang valid.' },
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
      body: JSON.stringify({ data: { display_name: displayName } }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });

    const payload: unknown = await updateRes.json().catch(() => null);
    if (!updateRes.ok) {
      return NextResponse.json(
        { error: extractAuthErrorMessage(payload, 'Gagal memperbarui nama tampilan.') },
        {
          status: updateRes.status >= 400 && updateRes.status < 500 ? updateRes.status : 400,
          headers: NO_STORE_HEADERS,
        }
      );
    }

    return NextResponse.json(
      { user: payload as User },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Layanan profil sementara tidak tersedia.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

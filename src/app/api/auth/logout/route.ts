import { NextResponse } from 'next/server';
import {
  NO_STORE_HEADERS,
  checkAuthRateLimit,
  clearSessionCookies,
  getClientIp,
  getSupabaseAuthConfig,
  rateLimitedResponse,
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

  const rateLimit = checkAuthRateLimit(`logout:${getClientIp(request)}`, 20, 60_000);
  if (!rateLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.',
      rateLimit.retryAfterSeconds
    );
  }

  const config = getSupabaseAuthConfig();
  const { accessToken } = await readSessionCookies();

  if (config && accessToken) {
    try {
      await fetch(`${config.url}/auth/v1/logout?scope=local`, {
        method: 'POST',
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${accessToken}`,
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(6_000),
      });
    } catch {
      // Tetap hapus cookie lokal meskipun pencabutan remote sedang terkendala.
    }
  }

  const response = NextResponse.json({ success: true }, { status: 200, headers: NO_STORE_HEADERS });
  clearSessionCookies(response, request);
  return response;
}

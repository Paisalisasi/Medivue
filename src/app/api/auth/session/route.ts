import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import {
  NO_STORE_HEADERS,
  checkAuthRateLimit,
  clearSessionCookies,
  computeExpiresAt,
  getClientIp,
  getJwtExpiresAt,
  getSupabaseAuthConfig,
  isJwtNearExpiry,
  rateLimitedResponse,
  readSessionCookies,
  setSessionCookies,
  verifySameOrigin,
  type SupabaseAuthSession,
} from '@/lib/auth/serverAuth';

export async function GET(request: Request) {
  const rateLimit = checkAuthRateLimit(`session:${getClientIp(request)}`, 60, 60_000);
  if (!rateLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.',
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

  const { accessToken, refreshToken } = await readSessionCookies();
  if (!accessToken && !refreshToken) {
    return NextResponse.json(
      { user: null, accessToken: null, expiresAt: null },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // Gunakan access token yang masih segar setelah diverifikasi ke Supabase.
  if (accessToken && !isJwtNearExpiry(accessToken, 60)) {
    try {
      const userRes = await fetch(`${config.url}/auth/v1/user`, {
        method: 'GET',
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${accessToken}`,
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(8_000),
      });

      if (userRes.ok) {
        const user = (await userRes.json()) as User;
        return NextResponse.json(
          {
            user,
            accessToken,
            expiresAt: getJwtExpiresAt(accessToken),
          },
          { status: 200, headers: NO_STORE_HEADERS }
        );
      }
    } catch {
      // Lanjut ke refresh token bila ada.
    }
  }

  // Refresh token dari HttpOnly cookie (tidak pernah dikirim ke browser JS).
  if (!refreshToken) {
    const response = NextResponse.json(
      { user: null, accessToken: null, expiresAt: null },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    clearSessionCookies(response, request);
    return response;
  }

  try {
    const refreshRes = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });

    if (!refreshRes.ok) {
      const response = NextResponse.json(
        { user: null, accessToken: null, expiresAt: null },
        { status: 200, headers: NO_STORE_HEADERS }
      );
      clearSessionCookies(response, request);
      return response;
    }

    const session = (await refreshRes.json()) as Partial<SupabaseAuthSession>;
    if (
      typeof session.access_token !== 'string' ||
      typeof session.refresh_token !== 'string' ||
      !session.user?.id
    ) {
      const response = NextResponse.json(
        { user: null, accessToken: null, expiresAt: null },
        { status: 200, headers: NO_STORE_HEADERS }
      );
      clearSessionCookies(response, request);
      return response;
    }

    const response = NextResponse.json(
      {
        user: session.user,
        accessToken: session.access_token,
        expiresAt: computeExpiresAt(session),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    // Rotasi cookie dengan pasangan token terbaru dari Supabase.
    setSessionCookies(response, request, {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Sesi sementara tidak dapat diperiksa.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

// Only foreground interaction renews the browser session. Background reads do not.
export async function POST(request: Request) {
  if (!verifySameOrigin(request)) return new NextResponse(null, {status:403, headers:NO_STORE_HEADERS});
  const {accessToken,refreshToken} = await readSessionCookies();
  if (!accessToken || !refreshToken || request.headers.get('authorization') !== 'Bearer ' + accessToken) {
    return new NextResponse(null, {status:401, headers:NO_STORE_HEADERS});
  }
  const response = new NextResponse(null, {status:204, headers:NO_STORE_HEADERS});
  setSessionCookies(response,request,{access_token:accessToken,refresh_token:refreshToken});
  return response;
}

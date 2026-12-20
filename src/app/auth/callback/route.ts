import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { mapProviderErrorCode, type OAuthErrorCode } from '@/lib/auth/security';
import {
  NO_STORE_HEADERS,
  OAUTH_TX_COOKIE,
  checkAuthRateLimit,
  clearOAuthTransactionCookie,
  getClientIp,
  getSupabaseAuthConfig,
  isValidAuthCode,
  isVerifiedUser,
  parseOAuthTransaction,
  resolveAppOrigin,
  setOAuthFlashCookie,
  setSessionCookies,
  type SupabaseAuthSession,
} from '@/lib/auth/serverAuth';

function redirectWithError(
  request: Request,
  origin: string,
  errorCode: OAuthErrorCode
): NextResponse {
  const target = new URL('/auth', origin);
  target.searchParams.set('oauth_error', errorCode);
  const response = NextResponse.redirect(target, {
    status: 302,
    headers: NO_STORE_HEADERS,
  });
  clearOAuthTransactionCookie(response, request);
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = resolveAppOrigin(request);

  const callbackLimit = checkAuthRateLimit(`oauth_callback:${getClientIp(request)}`, 30, 60_000);
  if (!callbackLimit.allowed) {
    return redirectWithError(request, origin, 'rate_limited');
  }

  // 1. Jika provider mengirim error, petakan ke kode statis (jangan refleksikan error_description mentah).
  const providerError = url.searchParams.get('error');
  if (providerError) {
    return redirectWithError(request, origin, mapProviderErrorCode(providerError));
  }

  // 2. Validasi format authorization code.
  const authCode = url.searchParams.get('code');
  if (!isValidAuthCode(authCode)) {
    return redirectWithError(request, origin, 'invalid_callback');
  }

  // 3. Wajib cocok dengan cookie transaksi PKCE HttpOnly dari tab ini (anti login-CSRF & replay).
  const cookieStore = await cookies();
  const tx = parseOAuthTransaction(cookieStore.get(OAUTH_TX_COOKIE)?.value);
  if (!tx) {
    return redirectWithError(request, origin, 'session_expired');
  }

  const config = getSupabaseAuthConfig();
  if (!config) {
    return redirectWithError(request, origin, 'server_config');
  }

  // 4. Tukar auth_code + code_verifier di server-side (verifier tidak pernah menyentuh JS browser).
  let session: SupabaseAuthSession;
  try {
    const tokenResponse = await fetch(`${config.url}/auth/v1/token?grant_type=pkce`, {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        auth_code: authCode,
        code_verifier: tx.verifier,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    if (!tokenResponse.ok) {
      return redirectWithError(request, origin, 'exchange_failed');
    }

    const payload = (await tokenResponse.json()) as Partial<SupabaseAuthSession>;
    if (
      typeof payload.access_token !== 'string' ||
      typeof payload.refresh_token !== 'string' ||
      !payload.user?.id
    ) {
      return redirectWithError(request, origin, 'exchange_failed');
    }
    session = payload as SupabaseAuthSession;
  } catch {
    return redirectWithError(request, origin, 'exchange_failed');
  }

  // 5. Pastikan email sudah terverifikasi sebelum menerbitkan sesi aplikasi.
  if (!isVerifiedUser(session.user)) {
    return redirectWithError(request, origin, 'email_unverified');
  }

  // 6. Pastikan baris profil awal tersedia untuk pengguna baru (idempoten, memakai JWT user + RLS).
  try {
    const userClient = createClient(config.url, config.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${session.access_token}` } },
    });
    await userClient.from('profiles').upsert(
      {
        id: session.user.id,
        age_range: 'dewasa_muda',
        tone_pref: 'santai',
        detail_pref: 'ringkas',
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );
  } catch {
    // Jangan menggagalkan login bila sinkronisasi profil awal sementara terkendala.
  }

  // 7. Redirect bersih tanpa ?code= maupun token di URL; hapus cookie transaksi sekali pakai.
  const destination = new URL(tx.redirectPath, origin);
  const response = NextResponse.redirect(destination, {
    status: 302,
    headers: NO_STORE_HEADERS,
  });

  clearOAuthTransactionCookie(response, request);
  setSessionCookies(response, request, session);
  if (tx.purpose === 'oauth') {
    setOAuthFlashCookie(response, request);
  }

  return response;
}

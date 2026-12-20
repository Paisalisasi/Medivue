import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';
import {
  AUTH_CALLBACK_PATH,
  hasSuspiciousInjectionPattern,
  isValidEmail,
  isValidPasswordInput,
  sanitizeRedirectPath,
} from '@/lib/auth/security';
import {
  NO_STORE_HEADERS,
  checkAuthRateLimit,
  computeExpiresAt,
  createPkcePair,
  extractAuthErrorMessage,
  getClientIp,
  getSupabaseAuthConfig,
  hashRateLimitKey,
  rateLimitedResponse,
  readSafeJsonBody,
  resolveAppOrigin,
  setOAuthTransactionCookie,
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
  const ipLimit = checkAuthRateLimit(`signup:ip:${clientIp}`, 5, 10 * 60_000);
  if (!ipLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak percobaan pendaftaran dari perangkat ini. Coba lagi beberapa menit lagi.',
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

  const parsed = await readSafeJsonBody(request, 2048);
  if (!parsed.ok) return parsed.response;

  const email = typeof parsed.data.email === 'string' ? parsed.data.email.trim().toLowerCase() : '';
  const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';
  const redirectPath = sanitizeRedirectPath(
    typeof parsed.data.redirectPath === 'string' ? parsed.data.redirectPath : null
  );

  if (!isValidEmail(email)) {
    return NextResponse.json(
      { error: 'Masukkan alamat email yang valid.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!isValidPasswordInput(password, 8)) {
    return NextResponse.json(
      { error: 'Kata sandi minimal 8 karakter dan tidak boleh berisi karakter kontrol.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (hasSuspiciousInjectionPattern(email) || hasSuspiciousInjectionPattern(password)) {
    return NextResponse.json(
      { error: 'Input mengandung karakter/pola yang tidak diizinkan.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const emailLimit = checkAuthRateLimit(`signup:email:${hashRateLimitKey(email)}`, 3, 10 * 60_000);
  if (!emailLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak percobaan pendaftaran untuk email ini. Coba lagi sebentar.',
      emailLimit.retryAfterSeconds
    );
  }

  const origin = resolveAppOrigin(request);
  const { verifier, challenge, nonce } = createPkcePair();
  const signupUrl = new URL('/auth/v1/signup', config.url);
  signupUrl.searchParams.set('redirect_to', `${origin}${AUTH_CALLBACK_PATH}`);

  try {
    const signupRes = await fetch(signupUrl.toString(), {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password,
        data: {
          display_name: email.split('@')[0].slice(0, 80),
        },
        code_challenge: challenge,
        code_challenge_method: 's256',
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    const payload: unknown = await signupRes.json().catch(() => null);
    if (!signupRes.ok) {
      return NextResponse.json(
        { error: extractAuthErrorMessage(payload, 'Gagal mendaftar. Silakan coba lagi.') },
        {
          status: signupRes.status >= 400 && signupRes.status < 500 ? signupRes.status : 400,
          headers: NO_STORE_HEADERS,
        }
      );
    }

    const record = (payload ?? {}) as Partial<SupabaseAuthSession> & { user?: User; id?: string };
    const user = record.user ?? (record.id ? (record as unknown as User) : null);
    const hasSession =
      typeof record.access_token === 'string' &&
      typeof record.refresh_token === 'string' &&
      Boolean(user?.id);

    if (hasSession && user) {
      try {
        const userClient = createClient(config.url, config.anonKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
          global: { headers: { Authorization: `Bearer ${record.access_token}` } },
        });
        await userClient.from('profiles').upsert(
          {
            id: user.id,
            age_range: 'dewasa_muda',
            tone_pref: 'santai',
            detail_pref: 'ringkas',
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );
      } catch {
        // Profil akan disinkronkan ulang saat pengguna masuk.
      }

      const response = NextResponse.json(
        {
          user,
          hasSession: true,
          accessToken: record.access_token,
          expiresAt: computeExpiresAt(record),
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
      setSessionCookies(response, request, {
        access_token: record.access_token!,
        refresh_token: record.refresh_token!,
        expires_in: record.expires_in,
      });
      return response;
    }

    // Jika konfirmasi email aktif, simpan verifier PKCE untuk verifikasi tautan email.
    const response = NextResponse.json(
      { user, hasSession: false, accessToken: null, expiresAt: null },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    setOAuthTransactionCookie(response, request, {
      verifier,
      nonce,
      redirectPath,
      purpose: 'oauth',
      createdAt: Date.now(),
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Layanan pendaftaran sedang tidak tersedia.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

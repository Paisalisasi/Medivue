import { NextResponse } from 'next/server';
import { AUTH_CALLBACK_PATH, hasSuspiciousInjectionPattern, isValidEmail } from '@/lib/auth/security';
import {
  NO_STORE_HEADERS,
  checkAuthRateLimit,
  createPkcePair,
  getClientIp,
  getSupabaseAuthConfig,
  hashRateLimitKey,
  rateLimitedResponse,
  readSafeJsonBody,
  resolveAppOrigin,
  setOAuthTransactionCookie,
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
  const ipLimit = checkAuthRateLimit(`forgot:ip:${clientIp}`, 5, 15 * 60_000);
  if (!ipLimit.allowed) {
    return rateLimitedResponse(
      'Terlalu banyak permintaan reset dari perangkat ini. Tunggu beberapa menit lalu coba lagi.',
      ipLimit.retryAfterSeconds
    );
  }

  const config = getSupabaseAuthConfig();
  if (!config) {
    return NextResponse.json(
      { error: 'Layanan akun sedang tidak tersedia. Coba lagi nanti.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readSafeJsonBody(request, 1024);
  if (!parsed.ok) return parsed.response;

  const email = typeof parsed.data.email === 'string' ? parsed.data.email.trim().toLowerCase() : '';
  if (!isValidEmail(email) || hasSuspiciousInjectionPattern(email)) {
    return NextResponse.json(
      { error: 'Masukkan alamat email yang valid.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // Cooldown per email agar tidak disalahgunakan untuk email bombing (tetap kembalikan respons netral).
  const emailLimit = checkAuthRateLimit(`forgot:email:${hashRateLimitKey(email)}`, 2, 15 * 60_000);
  if (!emailLimit.allowed) {
    return NextResponse.json({ success: true }, { status: 200, headers: NO_STORE_HEADERS });
  }

  const origin = resolveAppOrigin(request);
  const { verifier, challenge, nonce } = createPkcePair();
  const recoverUrl = new URL('/auth/v1/recover', config.url);
  recoverUrl.searchParams.set('redirect_to', `${origin}${AUTH_CALLBACK_PATH}`);

  try {
    await fetch(recoverUrl.toString(), {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        code_challenge: challenge,
        code_challenge_method: 's256',
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Kembalikan respons netral agar status pendaftaran email tidak bocor.
  }

  // Anti-enumerasi email: selalu kembalikan respons sukses netral.
  const response = NextResponse.json({ success: true }, { status: 200, headers: NO_STORE_HEADERS });
  setOAuthTransactionCookie(response, request, {
    verifier,
    nonce,
    redirectPath: '/auth/reset',
    purpose: 'recovery',
    createdAt: Date.now(),
  });
  return response;
}

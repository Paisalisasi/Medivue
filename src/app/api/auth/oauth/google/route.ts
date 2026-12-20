import { NextResponse } from 'next/server';
import {
  AUTH_CALLBACK_PATH,
  isTrustedSupabaseAuthorizeUrl,
  sanitizeRedirectPath,
} from '@/lib/auth/security';
import {
  NO_STORE_HEADERS,
  checkAuthRateLimit,
  createPkcePair,
  getClientIp,
  getSupabaseAuthConfig,
  resolveAppOrigin,
  setOAuthTransactionCookie,
} from '@/lib/auth/serverAuth';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = resolveAppOrigin(request);
  const redirectPath = sanitizeRedirectPath(url.searchParams.get('redirect'));

  const rateLimit = checkAuthRateLimit(`oauth_google:${getClientIp(request)}`, 20, 60_000);
  if (!rateLimit.allowed) {
    const target = new URL('/auth', origin);
    target.searchParams.set('oauth_error', 'rate_limited');
    return NextResponse.redirect(target, {
      status: 302,
      headers: {
        ...NO_STORE_HEADERS,
        'Retry-After': String(rateLimit.retryAfterSeconds),
      },
    });
  }

  const config = getSupabaseAuthConfig();
  if (!config) {
    const target = new URL('/auth', origin);
    target.searchParams.set('oauth_error', 'server_config');
    return NextResponse.redirect(target, { status: 302, headers: NO_STORE_HEADERS });
  }

  const { verifier, challenge, nonce } = createPkcePair();
  const callbackUrl = `${origin}${AUTH_CALLBACK_PATH}`;

  const authorizeUrl = new URL('/auth/v1/authorize', config.url);
  authorizeUrl.searchParams.set('provider', 'google');
  authorizeUrl.searchParams.set('redirect_to', callbackUrl);
  authorizeUrl.searchParams.set('code_challenge', challenge);
  authorizeUrl.searchParams.set('code_challenge_method', 's256');
  authorizeUrl.searchParams.set('scopes', 'openid email profile');
  authorizeUrl.searchParams.set('prompt', 'select_account');

  if (!isTrustedSupabaseAuthorizeUrl(authorizeUrl.toString(), config.url)) {
    const target = new URL('/auth', origin);
    target.searchParams.set('oauth_error', 'server_config');
    return NextResponse.redirect(target, { status: 302, headers: NO_STORE_HEADERS });
  }

  const response = NextResponse.redirect(authorizeUrl.toString(), {
    status: 302,
    headers: NO_STORE_HEADERS,
  });

  setOAuthTransactionCookie(response, request, {
    verifier,
    nonce,
    redirectPath,
    purpose: 'oauth',
    createdAt: Date.now(),
  });

  return response;
}

import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { readSessionCookies, verifySameOrigin } from '@/lib/auth/serverAuth';

function extractTokenFromHeader(request: Request): string | null {
  return request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1] ?? null;
}

// Use the caller's JWT with the public key so RLS remains enforced.
export async function authenticateRequest(request: Request) {
  let token = extractTokenFromHeader(request);
  if (!token) {
    const isSafeMethod = request.method === 'GET' || request.method === 'HEAD';
    if (!isSafeMethod && !verifySameOrigin(request)) {
      return null;
    }
    token = (await readSessionCookies()).accessToken;
  }
  if (!token) return null;

  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    }
  );
  const { data, error } = await client.auth.getUser(token);
  return error || !data.user ? null : { client, user: data.user };
}

export function unauthorized() {
  return NextResponse.json(
    { error: 'Silakan login kembali.' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}

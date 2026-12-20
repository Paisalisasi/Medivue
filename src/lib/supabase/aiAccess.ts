import { NextResponse } from 'next/server';
import { authenticateRequest, unauthorized } from './server';

const requests = new Map<string, { count: number; expiresAt: number }>();

// Per-process limit for authenticated AI endpoints. Supabase continues to guard auth.
export async function checkAiAccess(request: Request) {
  const auth = await authenticateRequest(request);
  if (!auth) return unauthorized();
  const now = Date.now();
  for (const [id, window] of requests) {
    if (window.expiresAt <= now) requests.delete(id);
  }
  const quota = requests.get(auth.user.id) ?? { count: 0, expiresAt: now + 60_000 };
  if (quota.count >= 30) {
    return NextResponse.json({ error: 'Terlalu banyak permintaan. Coba lagi sebentar.' }, {
      status: 429,
      headers: { 'Retry-After': String(Math.ceil((quota.expiresAt - now) / 1000)), 'Cache-Control': 'no-store' },
    });
  }
  quota.count += 1;
  requests.set(auth.user.id, quota);
  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > 128_000) {
    return NextResponse.json({ error: 'Data terlalu panjang.' }, { status: 413 });
  }
  return null;
}

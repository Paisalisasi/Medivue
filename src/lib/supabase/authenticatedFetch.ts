import { getValidAccessToken } from '@/lib/auth/tokenStore';

export class SessionExpiredError extends Error {}

export async function authenticatedFetch(input: string, init: RequestInit = {}) {
  const token = await getValidAccessToken();
  if (!token) throw new SessionExpiredError('Sesi berakhir. Silakan login kembali.');
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(input, { ...init, headers, credentials: 'same-origin', cache: 'no-store' });
}

/**
 * Penyimpanan access token jangka pendek hanya di memori tab (bukan localStorage).
 * Refresh token disimpan di HttpOnly cookie dan tidak pernah dikirim ke JavaScript.
 */

interface MemoryToken {
  owner: string;
  accessToken: string;
  expiresAtMs: number;
}

let generation = 0;
let currentToken: MemoryToken | null = null;
let inflightRefresh: Promise<string | null> | null = null;

export function setMemoryAccessToken(accessToken: string | null, expiresAtSeconds: number | null | undefined, owner: string) {
  if (!accessToken) {
    currentToken = null;
    return;
  }
  const expiresAtMs =
    typeof expiresAtSeconds === 'number' && Number.isFinite(expiresAtSeconds)
      ? expiresAtSeconds * 1000
      : Date.now() + 55 * 60_000;
  currentToken = { accessToken, expiresAtMs, owner };
}

export function clearMemoryAccessToken() {
  generation++;
  currentToken = null;
  inflightRefresh = null;
}

/**
 * Mengambil access token valid dari memori, atau menyegarkannya via /api/auth/session
 * (yang membaca refresh token dari HttpOnly cookie) bila hampir kedaluwarsa.
 */
export async function getValidAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  if (!currentToken) return null;
  if (currentToken.expiresAtMs - Date.now() > 60_000) {
    return currentToken.accessToken;
  }

  if (inflightRefresh) {
    return inflightRefresh;
  }

  const owner = currentToken.owner;
  const version = generation;
  inflightRefresh = (async () => {
    try {
      const response = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (generation !== version) return null;
      if (!response.ok) {
        if (response.status === 401) currentToken = null;
        return null;
      }
      const payload = (await response.json()) as {
        user?: {id:string};
        accessToken?: string | null;
        expiresAt?: number | null;
      };
      if (generation !== version) return null;
      if (payload.user?.id === owner && typeof payload.accessToken === 'string' && payload.accessToken) {
        setMemoryAccessToken(payload.accessToken, payload.expiresAt, owner);
        return payload.accessToken;
      }
      currentToken = null;
      return null;
    } catch {
      return null;
    } finally {
      if (generation === version) inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

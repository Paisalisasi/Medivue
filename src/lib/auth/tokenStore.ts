/**
 * Penyimpanan access token jangka pendek hanya di memori tab (bukan localStorage).
 * Refresh token disimpan di HttpOnly cookie dan tidak pernah dikirim ke JavaScript.
 */

interface MemoryToken {
  accessToken: string;
  expiresAtMs: number;
}

let currentToken: MemoryToken | null = null;
let inflightRefresh: Promise<string | null> | null = null;

export function setMemoryAccessToken(accessToken: string | null, expiresAtSeconds?: number | null) {
  if (!accessToken) {
    currentToken = null;
    return;
  }
  const expiresAtMs =
    typeof expiresAtSeconds === 'number' && Number.isFinite(expiresAtSeconds)
      ? expiresAtSeconds * 1000
      : Date.now() + 55 * 60_000;
  currentToken = { accessToken, expiresAtMs };
}

export function clearMemoryAccessToken() {
  currentToken = null;
  inflightRefresh = null;
}

/**
 * Mengambil access token valid dari memori, atau menyegarkannya via /api/auth/session
 * (yang membaca refresh token dari HttpOnly cookie) bila hampir kedaluwarsa.
 */
export async function getValidAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  if (currentToken && currentToken.expiresAtMs - Date.now() > 60_000) {
    return currentToken.accessToken;
  }

  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    try {
      const response = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) {
        currentToken = null;
        return null;
      }
      const payload = (await response.json()) as {
        accessToken?: string | null;
        expiresAt?: number | null;
      };
      if (typeof payload.accessToken === 'string' && payload.accessToken) {
        setMemoryAccessToken(payload.accessToken, payload.expiresAt);
        return payload.accessToken;
      }
      currentToken = null;
      return null;
    } catch {
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

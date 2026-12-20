import type { User } from '@supabase/supabase-js';

/**
 * Nama tampilan yang konsisten di seluruh aplikasi.
 *
 * Prioritas:
 * 1. `display_name` yang disimpan pengguna di halaman profil.
 * 2. `full_name` atau `name` dari provider OAuth (mis. Google).
 * 3. Prefix email sebagai fallback awal.
 */
export function getDisplayName(user: User | null | undefined, fallback = 'kamu'): string {
  if (!user) return fallback;

  const metadataName = user.user_metadata?.display_name;
  if (typeof metadataName === 'string' && metadataName.trim()) {
    return metadataName.trim();
  }

  const oauthFullName = user.user_metadata?.full_name;
  if (typeof oauthFullName === 'string' && oauthFullName.trim()) {
    return oauthFullName.trim();
  }

  const oauthName = user.user_metadata?.name;
  if (typeof oauthName === 'string' && oauthName.trim()) {
    return oauthName.trim();
  }

  const emailPrefix = user.email?.split('@')[0]?.trim();
  return emailPrefix || fallback;
}

import { createClient } from '@supabase/supabase-js';
import { getValidAccessToken } from '@/lib/auth/tokenStore';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

/**
 * Supabase Browser Client (Database / RLS only).
 *
 * Access token jangka pendek diambil dari memori tab (disegarkan lewat
 * /api/auth/session menggunakan HttpOnly cookie). Refresh token dan token
 * autentikasi tidak pernah disimpan di localStorage.
 */
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  accessToken: getValidAccessToken,
});

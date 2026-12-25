'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { clearCheckinProgress, pendingKeys, clearProfileCache, readProfileCache, saveProfileCache } from '@/lib/storage';
import { sanitizeRedirectPath } from '@/lib/auth/security';
import { clearMemoryAccessToken, setMemoryAccessToken } from '@/lib/auth/tokenStore';
import { UserProfile } from '@/types/user';
import { AuthContext } from './AuthContextInstance';
import { markActivity, forgetActivity, readActivity, watchActivity } from '@/lib/auth/browserSession';
import { IDLE_MS } from '@/lib/auth/idle';
import { useFeedback } from './FeedbackContext';

const OAUTH_FLASH_COOKIE = 'mv_oauth_flash';

function consumeOAuthFlashCookie(): boolean {
  if (typeof document === 'undefined') return false;
  const hasFlash = document.cookie
    .split(';')
    .some((part) => part.trim().startsWith(`${OAUTH_FLASH_COOKIE}=1`));
  if (hasFlash) {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${OAUTH_FLASH_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }
  return hasFlash;
}

function buildClientSession(
  user: User,
  accessToken: string,
  expiresAt?: number | null
): Session {
  // Refresh token sengaja tidak disimpan di state JS maupun localStorage (hanya di HttpOnly cookie).
  return {
    access_token: accessToken,
    refresh_token: '',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: typeof expiresAt === 'number' ? expiresAt : undefined,
    user,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const notify = useFeedback();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [expired, setExpired] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const fetchProfile = useCallback(async (userId: string) => {
    const cached = readProfileCache<UserProfile>(userId);
    if (cached) setProfile(cached);

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!error && data) {
        setProfile(data as UserProfile);
        saveProfileCache(userId, data);
      }
    } catch {
      // Cache lokal tetap ditampilkan bila server sementara tidak terjangkau.
    }
  }, []);

  // Inisialisasi sesi dari HttpOnly cookie melalui /api/auth/session.
  useEffect(() => {
    let cancelled = false;

    const loadSession = async () => {
      try {
        const res = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });

        if (cancelled) return;

        if (!res.ok) {
          clearMemoryAccessToken();
          setUser(null);
          setSession(null);
          setProfile(null);
          return;
        }

        const payload = (await res.json()) as {
          user?: User | null;
          accessToken?: string | null;
          expiresAt?: number | null;
        };

        if (cancelled) return;
        const activity = readActivity();
        const oauth = consumeOAuthFlashCookie();
        if (!oauth && window.location.pathname !== '/auth/reset' && activity && Date.now()-activity.at >= IDLE_MS && (!payload.user || payload.user.id === activity.owner)) {
          setExpired(true);
          forgetActivity();
          clearMemoryAccessToken();
          if (payload.user) await fetch('/api/auth/logout',{method:'POST'}).catch(()=>null);
          if (window.location.pathname === '/') window.location.replace('/auth?redirect=/dashboard&expired=1');
          return;
        }
        if (payload.user && payload.accessToken) {
          if (oauth || window.location.pathname === '/auth/reset' || activity?.owner !== payload.user.id) markActivity(payload.user.id);
          setMemoryAccessToken(payload.accessToken, payload.expiresAt, payload.user.id);
          setUser(payload.user);
          setSession(buildClientSession(payload.user, payload.accessToken, payload.expiresAt));
          if (oauth) {
            notify('Login berhasil.', window.location.pathname);
          }
        } else {
          clearMemoryAccessToken();
          setUser(null);
          setSession(null);
          setProfile(null);
        }
      } catch {
        if (!cancelled) {
          clearMemoryAccessToken();
          setUser(null);
          setSession(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [notify]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    return watchActivity(userId, expired => {
      clearMemoryAccessToken();
      clearProfileCache(userId);
      setUser(null);
      setSession(null);
      setProfile(null);
      setExpired(expired);
      if (expired) {
        forgetActivity();
        void fetch('/api/auth/logout', {method:'POST',keepalive:true}).catch(()=>null);
      }
    });
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const cached = readProfileCache<UserProfile>(userId);
    if (cached) {
      queueMicrotask(() => {
        if (!cancelled) setProfile(cached);
      });
    }
    void supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!cancelled && !error && data) {
          setProfile(data as UserProfile);
          saveProfileCache(userId, data);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const signIn = async (email: string, pass: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pass }),
      });

      const payload = (await res.json().catch(() => null)) as {
        error?: string;
        user?: User;
        accessToken?: string;
        expiresAt?: number;
      } | null;

      if (!res.ok || !payload?.user || !payload.accessToken) {
        const retryAfterHeader = Number(res.headers.get('Retry-After') ?? 0);
        const retryAfterSeconds =
          Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
            ? Math.ceil(retryAfterHeader)
            : undefined;
        return {
          error: new Error(payload?.error || 'Email atau kata sandi tidak cocok.'),
          retryAfterSeconds,
        };
      }

      setExpired(false);
      markActivity(payload.user.id);
      setMemoryAccessToken(payload.accessToken, payload.expiresAt, payload.user.id);
      setUser(payload.user);
      setSession(buildClientSession(payload.user, payload.accessToken, payload.expiresAt));
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err : new Error('Gagal masuk') };
    }
  };

  const signUp = async (email: string, pass: string, redirectPath = '/dashboard') => {
    const safePath = sanitizeRedirectPath(redirectPath);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pass, redirectPath: safePath }),
      });

      const payload = (await res.json().catch(() => null)) as {
        error?: string;
        user?: User | null;
        hasSession?: boolean;
        accessToken?: string | null;
        expiresAt?: number | null;
      } | null;

      if (!res.ok) {
        return {
          error: new Error(payload?.error || 'Gagal mendaftar'),
          session: null,
          user: null,
        };
      }

      const nextUser = payload?.user ?? null;
      if (payload?.hasSession && nextUser && payload.accessToken) {
        const nextSession = buildClientSession(nextUser, payload.accessToken, payload.expiresAt);
        setExpired(false);
        setMemoryAccessToken(payload.accessToken, payload.expiresAt, nextUser.id);
        markActivity(nextUser.id);
        setUser(nextUser);
        setSession(nextSession);
        return { error: null, session: nextSession, user: nextUser };
      }

      return { error: null, session: null, user: nextUser };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error('Gagal mendaftar'),
        session: null,
        user: null,
      };
    }
  };

  const signInWithGoogle = async (redirectPath = '/dashboard') => {
    const safePath = sanitizeRedirectPath(redirectPath);
    try {
      const target = `/api/auth/oauth/google?redirect=${encodeURIComponent(safePath)}`;
      window.location.assign(target);
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err : new Error('Gagal memulai login dengan Google.') };
    }
  };

  const resetPassword = async (email: string) => {
    try {
      const res = await fetch('/api/auth/forgot', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        return { error: new Error(payload?.error || 'Gagal mengirim tautan reset.') };
      }
      return { error: null };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error('Gagal mengirim tautan reset.'),
      };
    }
  };

  const updatePassword = async (password: string) => {
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        return { error: new Error(payload?.error || 'Gagal memperbarui kata sandi.') };
      }
      return { error: null };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error('Gagal memperbarui kata sandi.'),
      };
    }
  };

  const updateDisplayName = async (displayName: string) => {
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName }),
      });

      const payload = (await res.json().catch(() => null)) as {
        error?: string;
        user?: User;
      } | null;

      if (!res.ok || !payload?.user) {
        return { error: new Error(payload?.error || 'Gagal memperbarui nama tampilan.') };
      }

      setUser(payload.user);
      setSession((prev) => (prev ? { ...prev, user: payload.user! } : prev));
      return { error: null };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error('Gagal memperbarui nama tampilan.'),
      };
    }
  };

  const signOut = async (allowDiscard = false) => {
    const activeUserId = user?.id;
    const keys = activeUserId ? pendingKeys(activeUserId) : [];
    if (keys.length && !allowDiscard && !window.confirm('Ada draf atau data lokal yang mungkin belum tersinkron. Keluar akan menghapus salinan lokal akun ini. Pilih Batal untuk menyimpannya dulu. Tetap keluar?')) return;
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    });

    if (!res.ok) {
      throw new Error('Gagal keluar dari sesi. Silakan coba lagi.');
    }

    clearMemoryAccessToken();
    forgetActivity();
    if (activeUserId) {
      clearProfileCache(activeUserId);
      clearCheckinProgress(activeUserId);
      for (const key of keys) window.localStorage.removeItem(key);
    }
    setUser(null);
    setSession(null);
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile: profile?.id === user?.id ? profile : null,
        isLoading,
        expired,
        signIn,
        signUp,
        signInWithGoogle,
        resetPassword,
        updatePassword,
        updateDisplayName,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

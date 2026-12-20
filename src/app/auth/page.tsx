'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { getOAuthErrorMessage, sanitizeRedirectPath } from '@/lib/auth/security';
import Logo from '@/components/atoms/brand/Logo';
import { PageSkeleton, Skeleton } from '@/components/atoms/Skeleton';
import { useFeedback } from '@/contexts/FeedbackContext';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  History,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  ClipboardList,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';

/** Logo Google resmi (empat warna) untuk tombol OAuth. */
function GoogleIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.38Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.39l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.59A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.41 13.94a6 6 0 0 1 0-3.88V7.47H3.06a10 10 0 0 0 0 9.06l3.35-2.59Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.94c1.47 0 2.79.5 3.83 1.49l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.47l3.35 2.59C7.2 7.7 9.4 5.94 12 5.94Z"
      />
    </svg>
  );
}

function AuthContent() {
  const notify = useFeedback();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);
  const isLockedOut = isLogin && lockoutRemaining > 0;

  const { user, isLoading, signIn, signUp, signInWithGoogle } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const redirectPath = sanitizeRedirectPath(rawRedirect);
  const oauthErrorCode = searchParams.get('oauth_error');

  useEffect(() => {
    const mapped = getOAuthErrorMessage(oauthErrorCode);
    if (!mapped) return;
    queueMicrotask(() => {
      setErrorMsg(mapped);
      setIsGoogleLoading(false);
    });

    // Bersihkan parameter error dari URL agar tidak muncul ulang saat refresh.
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete('oauth_error');
    window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
  }, [oauthErrorCode]);

  useEffect(() => {
    // Reset status loading bila pengguna menekan tombol Back dari halaman Google (bfcache).
    const handlePageShow = () => setIsGoogleLoading(false);
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  useEffect(() => {
    if (!lockoutUntil) {
      setLockoutRemaining(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setLockoutRemaining(remaining);
      if (remaining <= 0) setLockoutUntil(null);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutUntil]);

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(redirectPath);
    }
  }, [isLoading, user, router, redirectPath]);

  const switchMode = (nextIsLogin: boolean) => {
    setIsLogin(nextIsLogin);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isLogin && isLockedOut) {
      setErrorMsg(`Terlalu banyak percobaan gagal. Coba lagi dalam ${lockoutRemaining} detik.`);
      return;
    }

    if (!email || !password) {
      setErrorMsg('Mohon isi email dan kata sandi.');
      return;
    }

    if (!isLogin && password.length < 8) {
      setErrorMsg('Kata sandi minimal 8 karakter.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (isLogin) {
        const { error, retryAfterSeconds } = await signIn(email, password);
        if (error) {
          const lower = error.message.toLowerCase();
          if (typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0) {
            setLockoutUntil(Date.now() + retryAfterSeconds * 1000);
            setLockoutRemaining(retryAfterSeconds);
            setErrorMsg(`${error.message} Coba lagi dalam ${retryAfterSeconds} detik.`);
          } else if (lower.includes('email not confirmed')) {
            setErrorMsg(
              'Email belum dikonfirmasi. Silakan periksa kotak masuk atau spam untuk tautan verifikasi.'
            );
          } else if (lower.includes('invalid login credentials')) {
            setErrorMsg(
              'Email atau kata sandi tidak cocok. Jika baru mendaftar, pastikan email sudah dikonfirmasi.'
            );
          } else {
            setErrorMsg(error.message);
          }
        } else {
          setLockoutUntil(null);
          setLockoutRemaining(0);
          notify('Login berhasil.', redirectPath);
        }
      } else {
        const { error, session, user } = await signUp(email, password, redirectPath);
        if (error) {
          setErrorMsg(error.message);
        } else if (user && (!user.identities || user.identities.length === 0)) {
          setErrorMsg(
            'Email ini sudah terdaftar sebelumnya. Silakan beralih ke tab Masuk (Login) atau gunakan kata sandi yang sesuai.'
          );
        } else if (!session) {
          // Supabase mewajibkan email confirmation
          setSuccessMsg(
            'Pendaftaran berhasil! Buka email konfirmasi dan klik tautan verifikasi untuk melanjutkan.'
          );
        } else {
          notify('Akun berhasil dibuat.', redirectPath);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan sistem');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsGoogleLoading(true);

    const { error } = await signInWithGoogle(redirectPath);

    if (error) {
      setErrorMsg(error.message);
      setIsGoogleLoading(false);
    }
  };

  if (isLoading || user) {
    return <PageSkeleton form label="Memeriksa sesi" />;
  }

  return (
    <div className="min-h-svh bg-[#f1faf6]">
      <div className="mx-auto grid min-h-svh max-w-[1600px] lg:grid-cols-[.44fr_.56fr]">
        <aside className="hidden bg-[#e1f4f4] px-8 py-10 text-[#1b365d] lg:flex lg:flex-col lg:justify-center xl:px-12">
          <div className="mx-auto w-full max-w-xl">
            <div className="mb-9 flex flex-col items-center gap-3">
              <Logo size="lg" className="!h-16" />
              <p className="text-center text-sm font-semibold">AI Health Navigation & Wellbeing Companion</p>
            </div>
            <h2 className="text-3xl font-semibold leading-tight tracking-[-.035em] xl:text-4xl">
              Pahami gejalamu, jalani hari dengan lebih tenang.
            </h2>
            <p className="mt-4 text-sm leading-6 xl:text-base">
              Kenali kondisi kesehatanmu, simpan riwayat pemeriksaan, dan temukan langkah selanjutnya bersama Medivue.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                { icon: History, title: 'Riwayat kesehatan dalam satu tempat', text: 'Akses kembali hasil cek gejalamu kapan saja.' },
                { icon: ClipboardList, title: 'Ringkasan siap dibawa ke dokter', text: 'Mudahkan konsultasi dengan ringkasan gejala yang terorganisir.' },
                { icon: ShieldCheck, title: 'Privasi kesehatanmu adalah prioritas', text: 'Kelola informasi kesehatan melalui akun pribadimu.' },
              ].map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-center gap-4 rounded-2xl bg-[#c6eaf1] p-4">
                  <Icon className="h-8 w-8 shrink-0" />
                  <div className="border-l border-[#1b365d]/20 pl-4">
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="mt-1 text-xs leading-5">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-start gap-3 rounded-2xl bg-[#005b96] p-4 text-white">
              <AlertCircle className="mt-1 h-6 w-6 shrink-0 text-[#ffcbca]" />
              <div>
                <p className="text-sm font-semibold">Informasi penting</p>
                <p className="mt-1 text-xs leading-5 text-white/90">Medivue memberi informasi awal, bukan diagnosis. Selalu utamakan pemeriksaan tenaga medis.</p>
              </div>
            </div>
          </div>
        </aside>

        {/* Panel kanan: form */}
        <div className="flex flex-col justify-center px-4 py-8 sm:px-8 lg:px-10 xl:px-14">
          <div className="mx-auto w-full max-w-2xl rounded-[1.75rem] border border-[#dce5e4] bg-white p-6 shadow-sm sm:p-9 lg:p-10">
          <div className="lg:hidden">
            <Logo size="md" />
          </div>

          <div className="mt-6 lg:mt-0">
            <h1 className="text-2xl font-semibold tracking-[-.03em] text-[#1b365d] sm:text-3xl">
              {isLogin ? 'Selamat datang kembali.' : 'Buat akun Medivue.'}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {isLogin
                ? 'Masuk untuk mulai cek gejala dan mengakses catatan harianmu.'
                : 'Buat akun untuk mulai cek gejala dan menyimpan riwayat kesehatanmu.'}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 rounded-xl border border-[#d8e9e9] bg-[#f1faf6] p-1.5 text-sm font-semibold">
            <button
              type="button"
              onClick={() => switchMode(true)}
              aria-pressed={isLogin}
              className={`flex items-center justify-center gap-2 rounded-lg px-2 py-3 transition ${
                isLogin ? 'bg-white text-[#1b365d] shadow-sm ring-1 ring-[#d8e9e9]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LogIn className="h-4 w-4" /> Masuk
            </button>
            <button
              type="button"
              onClick={() => switchMode(false)}
              aria-pressed={!isLogin}
              className={`flex items-center justify-center gap-2 rounded-lg px-2 py-3 transition ${
                !isLogin ? 'bg-white text-[#1b365d] shadow-sm ring-1 ring-[#d8e9e9]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserPlus className="h-4 w-4" /> Daftar
            </button>
          </div>

          <div className="mt-5">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSubmitting || isGoogleLoading}
              aria-busy={isGoogleLoading}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isGoogleLoading ? (
                <>
                  <Skeleton className="h-3 w-5 text-slate-400" />
                  Menghubungkan ke Google...
                </>
              ) : (
                <>
                  <GoogleIcon />
                  {isLogin ? 'Masuk dengan Google' : 'Daftar dengan Google'}
                </>
              )}
            </button>

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-slate-200" />
              <span className="text-[11px] font-semibold uppercase tracking-[.12em] text-slate-400">
                atau dengan email
              </span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-danger-line bg-danger-soft p-3.5 text-xs leading-5 text-danger-strong"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                <span>
                  {errorMsg}
                  {isLockedOut ? ` (tunggu ${lockoutRemaining} detik)` : ''}
                </span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-brand-200 bg-surface p-3.5 text-xs leading-5 text-brand-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{successMsg}</span>
              </div>
            )}

            <div>
              <label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Alamat email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  disabled={isLockedOut}
                  className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <label htmlFor="password" className="block text-xs font-semibold text-slate-700">
                  Kata sandi
                </label>
                {isLogin && (
                  <Link
                    href="/auth/forgot"
                    className="text-xs font-semibold text-brand-700 hover:underline"
                  >
                    Lupa kata sandi?
                  </Link>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isLogin ? 'Kata sandi' : 'Minimal 8 karakter'}
                  disabled={isLockedOut}
                  className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-12 text-sm text-slate-800 placeholder-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                />
                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-500 hover:text-[#1b365d]">
                  {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-4">
              <Link href="/" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#c6e1e3] bg-[#e1f4f4] px-3 py-3 text-sm font-semibold text-[#1b365d] transition hover:bg-[#c6eaf1]">
                <ArrowLeft className="h-4 w-4" /> Kembali
              </Link>
              <button
                type="submit"
                disabled={isSubmitting || isGoogleLoading || isLockedOut}
                aria-busy={isSubmitting}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1b365d] px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-brand-700/25 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? (
                  <><Skeleton className="h-2.5 w-6" />{isLogin ? 'Sedang masuk…' : 'Membuat akun…'}</>
                ) : isLockedOut ? (
                  <>Tunggu {lockoutRemaining} dtk</>
                ) : isLogin ? (
                  <>
                    Masuk <ArrowRight className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    Daftar <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>

            <p className="flex items-start gap-2 text-[11px] leading-5 text-slate-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              Privasi data kesehatan dilindungi Row Level Security (RLS).
            </p>
            <p className="text-xs leading-5 text-slate-500 lg:hidden">Medivue memberi informasi awal. Selalu utamakan pemeriksaan tenaga medis.</p>
          </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={<PageSkeleton form label="Memuat halaman masuk" />}
    >
      <AuthContent />
    </Suspense>
  );
}

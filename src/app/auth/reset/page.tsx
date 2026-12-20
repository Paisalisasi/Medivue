'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { Skeleton, SkeletonLines } from '@/components/atoms/Skeleton';

export default function ResetPasswordPage() {
  const { user, isLoading, updatePassword } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (password.length < 8) {
      setErrorMsg('Kata sandi minimal 8 karakter.');
      return;
    }

    if (password !== confirm) {
      setErrorMsg('Konfirmasi kata sandi belum sama.');
      return;
    }

    setIsSubmitting(true);
    const { error } = await updatePassword(password);
    setIsSubmitting(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setIsSuccess(true);
    setTimeout(() => router.replace('/dashboard'), 1600);
  };

  return (
    <div className="auth-recovery flex min-h-svh flex-col items-center justify-center px-5 py-12 sm:px-8">
      <div className="w-full max-w-2xl rounded-[1.75rem] border border-[#dce5e4] bg-white p-6 shadow-[0_18px_50px_rgba(27,54,93,.16)] sm:p-10">
        <div className="mx-auto max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-700/10 bg-surface px-3 py-1.5 text-xs font-semibold text-brand-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Kata sandi baru
          </span>

          {isLoading ? (
            <div role="status" className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-300">
              <span className="sr-only">Memeriksa tautan reset…</span>
              <SkeletonLines />
            </div>
          ) : isSuccess ? (
            <div className="mt-6 space-y-4">
              <h1 className="text-2xl font-semibold tracking-[-.03em] text-[#1b365d] sm:text-3xl">
                Kata sandi diperbarui.
              </h1>
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-brand-200 bg-surface p-3.5 text-sm leading-6 text-brand-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span>
                  Sesi di perangkat lain sudah dikeluarkan. Kamu akan diarahkan ke dashboard.
                </span>
              </div>
              <Link
                href="/dashboard"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b365d] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
              >
                Buka dashboard
              </Link>
            </div>
          ) : !user ? (
            <div className="mt-6 space-y-4">
              <h1 className="text-2xl font-semibold tracking-[-.03em] text-[#1b365d] sm:text-3xl">
                Tautan tidak valid atau kedaluwarsa.
              </h1>
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-danger-line bg-danger-soft p-3.5 text-sm leading-6 text-danger-strong"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                <span>
                  Tautan reset hanya bisa dipakai sekali dan memiliki batas waktu. Minta tautan baru
                  untuk melanjutkan.
                </span>
              </div>
              <Link
                href="/auth/forgot"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b365d] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
              >
                Minta tautan baru
              </Link>
              <Link
                href="/auth"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Kembali ke halaman masuk
              </Link>
            </div>
          ) : (
            <>
              <h1 className="mt-4 text-2xl font-semibold tracking-[-.03em] text-[#1b365d] sm:text-3xl">
                Buat kata sandi baru.
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Gunakan minimal 8 karakter. Setelah disimpan, sesi di perangkat lain akan dikeluarkan.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-danger-line bg-danger-soft p-3.5 text-xs leading-5 text-danger-strong"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="new-password"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Kata sandi baru
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="new-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-12 text-sm text-slate-800 placeholder-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                    <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-500 hover:text-[#1b365d]">
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Ulangi kata sandi
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="confirm-password"
                      type={showConfirm ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      placeholder="Ulangi kata sandi baru"
                      className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-12 text-sm text-slate-800 placeholder-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                    <button type="button" onClick={() => setShowConfirm((value) => !value)} aria-label={showConfirm ? 'Sembunyikan konfirmasi kata sandi' : 'Tampilkan konfirmasi kata sandi'} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-500 hover:text-[#1b365d]">
                      {showConfirm ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1b365d] px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-brand-950/10 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Skeleton className="h-2.5 w-6" />
                      Menyimpan...
                    </>
                  ) : (
                    'Simpan kata sandi baru'
                  )}
                </button>
              </form>
            </>
          )}
          <Link href="/auth" className="mt-9 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#1b365d] hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kembali ke masuk
          </Link>
        </div>
      </div>
    </div>
  );
}

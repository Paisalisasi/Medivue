'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail, ShieldCheck } from 'lucide-react';
import { Skeleton } from '@/components/atoms/Skeleton';

export default function ForgotPasswordPage() {
  const { resetPassword, user } = useAuth();
  const [input, setEmail] = useState<string | null>(null);
  const email = input ?? user?.email ?? '';
  const backHref = user ? '/profile?tab=security' : '/auth';
  const backLabel = user ? 'Kembali ke keamanan akun' : 'Kembali ke halaman masuk';
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (!email.trim()) {
      setErrorMsg('Masukkan alamat email akunmu.');
      return;
    }

    setIsSubmitting(true);
    const { error } = await resetPassword(email.trim());
    setIsSubmitting(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setIsSent(true);
  };

  return (
    <div className="auth-recovery flex min-h-svh flex-col items-center justify-center px-5 py-12 sm:px-8">
      <div className="w-full max-w-2xl rounded-[1.75rem] border border-[#dce5e4] bg-white p-6 shadow-[0_18px_50px_rgba(27,54,93,.16)] sm:p-10">
        <div className="mx-auto max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-700/10 bg-surface px-3 py-1.5 text-xs font-semibold text-brand-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Pemulihan akun
          </span>

          <h1 className="mt-4 text-2xl font-semibold tracking-[-.03em] text-[#1b365d] sm:text-3xl">
            Lupa kata sandi?
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Masukkan email yang kamu pakai untuk masuk. Kami akan mengirim tautan untuk membuat kata
            sandi baru.
          </p>

          {isSent ? (
            <div className="mt-6 space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-brand-200 bg-surface p-3.5 text-sm leading-6 text-brand-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span>
                  Jika email tersebut terdaftar, tautan reset sudah dikirim. Periksa inbox dan folder
                  spam, lalu ikuti tautan di dalamnya.
                </span>
              </div>
              <Link
                href={backHref}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b365d] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
              >
                {backLabel}
              </Link>
            </div>
          ) : (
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
                <label htmlFor="reset-email" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Alamat email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="reset-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nama@email.com"
                    className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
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
                    Mengirim tautan...
                  </>
                ) : (
                  'Kirim tautan reset'
                )}
              </button>

              <p className="flex items-start gap-2 text-[11px] leading-5 text-slate-500">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />
                Demi keamanan, kami tidak memberi tahu apakah sebuah email terdaftar.
              </p>
            </form>
          )}
          {!isSent && <Link href={backHref} className="mt-9 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#1b365d] hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {backLabel}
          </Link>}
        </div>
      </div>
    </div>
  );
}

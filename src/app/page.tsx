'use client';

import Link from 'next/link';
import Image from 'next/image';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  CalendarCheck,
  BookHeart,
  ClipboardList,
  Send,
  Check,
  ChevronDown,
  FileCheck2,
  HeartPulse,
  Home,
  MessageCircleHeart,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { URGENCY_META, URGENCY_ORDER } from '@/lib/urgency';
import type { UrgencyLevel } from '@/types/triage';

const STEPS = [
  {
    number: '01',
    title: 'Ceritakan yang kamu rasakan',
    text: 'Jawab enam pertanyaan singkat tentang keluhan, kecemasan, dan pilihan akses layanan kesehatanmu.',
    icon: MessageCircleHeart,
  },
  {
    number: '02',
    title: 'Lihat tingkat urgensinya',
    text: 'Medivue memeriksa tanda bahaya lebih dulu, lalu membantu memetakan apakah kamu perlu ke IGD, dokter, atau istirahat di rumah.',
    icon: Sparkles,
  },
  {
    number: '03',
    title: 'Ambil langkah berikutnya',
    text: 'Dapatkan saran praktis, latihan napas, dan ringkasan siap bawa ke dokter saat kamu berkonsultasi.',
    icon: FileCheck2,
  },
];

const LEVEL_ICONS: Record<UrgencyLevel, typeof HeartPulse> = {
  darurat: ShieldAlert,
  segera: AlertTriangle,
  terjadwal: CalendarCheck,
  pantau_di_rumah: Home,
};

const FAQS = [
  {
    q: 'Apakah Medivue memberi diagnosis?',
    a: 'Tidak. Medivue membantu memahami tingkat urgensi dan langkah awal. Hasilnya bukan diagnosis resmi dan tetap perlu dikonfirmasi tenaga medis.',
  },
  {
    q: 'Apakah harus punya akun?',
    a: 'Ya. Masuk atau buat akun Medivue terlebih dahulu untuk mulai cek gejala dan mengakses riwayat pengecekanmu.',
  },
  {
    q: 'Di mana data saya disimpan?',
    a: 'Riwayat pengecekan dan surat dokter saat ini tersimpan di browser perangkatmu. Kamu bisa menghapusnya dengan membersihkan data browser.',
  },
  {
    q: 'Bagaimana kalau gejalanya terasa darurat?',
    a: 'Jangan menunggu hasil aplikasi. Segera ke IGD terdekat atau hubungi 119. Medivue akan menampilkan peringatan darurat jika mendeteksi tanda bahaya.',
  },
];

export default function HomePage() {
  const { user } = useAuth();
  const primaryHref = user ? '/checkin' : '/auth?redirect=/checkin';

  return (
    <div className="overflow-hidden bg-[#f1faf6] text-slate-900">
      {/* ============================= HERO (Slide 1) ============================= */}
      <section className="relative flex min-h-[680px] flex-col overflow-hidden bg-[#e1f4f4] lg:min-h-[min(816px,100svh)]">
        <Image
          src="/hero-medivue-figma.png"
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        <div className="relative mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 px-5 pb-16 pt-28 sm:px-8 lg:grid-cols-[1.1fr_.9fr] lg:gap-16 lg:px-16 lg:pb-24 lg:pt-28">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-700/10 bg-[#e1f4f4]/90 px-3.5 py-2 text-xs font-semibold text-brand-700">
              <span className="h-2 w-2 rounded-full bg-brand-500" />
              Pendamping triase kesehatan, bukan pengganti dokter
            </div>

            <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-[1.06] tracking-[-0.045em] text-[#1b365d] sm:text-5xl lg:text-[3.65rem]">
              Bingung harus ke IGD, dokter, atau{' '}
              <span className="text-[#005b96]">istirahat di rumah?</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-slate-700/80 sm:text-lg">
              Medivue membantumu memetakan tingkat urgensi keluhan dengan bahasa yang menenangkan —
              tanpa menebak-nebak penyakit dari internet.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href={primaryHref}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#1b365d] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-500/20 transition hover:bg-brand-700"
              >
                Mulai cek gejala
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#cara-kerja"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-brand-700/10 bg-[#a9dce0]/90 px-5 py-3 text-sm font-semibold text-brand-700 transition hover:bg-white"
              >
                Lihat cara kerjanya <ArrowDown className="h-4 w-4" />
              </a>
            </div>
            {!user && (
              <p className="mt-3 text-xs text-slate-600">Masuk atau daftar untuk mulai cek gejala.</p>
            )}
          </div>

          {/* Preview Hasil Card */}
          <div className="relative mx-auto w-full max-w-md lg:ml-auto">
             <div className="relative rounded-[1.5rem] border border-white/60 bg-[#e1f4f4]/95 p-6 shadow-[0_12px_36px_rgba(27,54,93,.19)] backdrop-blur-sm sm:p-7">
               <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-brand-500">Contoh Hasil</p>
                    <h2 className="mt-1 text-lg font-semibold text-brand-700">Sakit kepala & badan pegal</h2>
                  </div>
                  <span className="shrink-0 rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-brand-700">
                    Pantau di rumah
                  </span>
               </div>
               <div className="mt-4 space-y-2 text-sm text-slate-600">
                  <div className="flex items-center gap-2"><Check className="h-4 w-4 text-brand-500" /> Istirahat cukup</div>
                  <div className="flex items-center gap-2"><Check className="h-4 w-4 text-brand-500" /> Pantau suhu tubuh</div>
               </div>
             </div>
          </div>
        </div>
      </section>

      {/* ============================ CARA KERJA (Slide 3) ============================ */}
      <section id="cara-kerja" className="bg-[#f1faf6] scroll-mt-16">
        <div className="mx-auto max-w-7xl px-5 py-16 text-center sm:px-8 sm:py-24">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-500">Alurnya Sederhana</p>
          <h2 className="mt-3 text-3xl font-semibold text-brand-700 sm:text-4xl mb-12">Dari bingung jadi tahu mau ngapain.</h2>

          <div className="grid gap-5 sm:grid-cols-3 lg:gap-12">
            {STEPS.map(({ number, title, text, icon: Icon }) => (
              <div
                key={number}
                className="rounded-3xl border border-[#d8e9e9] bg-white p-8 shadow-[0_8px_24px_rgba(27,54,93,.10)] sm:p-10"
              >
                <span className="text-2xl font-bold text-brand-700/20 block mb-2 sm:text-4xl sm:mb-4">{number}</span>
                <Icon className="mx-auto mb-5 h-12 w-12 text-[#1b365d] sm:h-16 sm:w-16 sm:mb-7" />
                <h3 className="text-sm font-semibold text-brand-700 mb-1.5 sm:text-xl sm:mb-3">{title}</h3>
                <p className="text-xs text-slate-600 sm:text-sm">{text}</p>
              </div>
            ))}
          </div>

        </div>
      </section>

      <section id="fitur" className="scroll-mt-24 bg-[#f1faf6]">
        <div className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 sm:pb-24">
          <div className="mb-8 max-w-3xl">
            <h2 className="text-3xl font-semibold tracking-tight text-[#1b365d] sm:text-4xl">Lebih dari sekadar gejala.</h2>
            <p className="mt-3 text-base leading-7 text-slate-600">Pahami situasi, susun prioritas, dan persiapkan langkah berikutnya dengan tenang.</p>
          </div>
          <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
            <article className="rounded-3xl border border-[#d8e9e9] bg-white p-6 sm:p-8">
              <h3 className="text-xl font-semibold text-[#1b365d]">Cek gejala interaktif</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Ceritakan keluhanmu melalui dialog terarah yang santai.</p>
              <div className="mt-6 rounded-2xl border border-[#d8e9e9] bg-[#f1faf6] p-4">
                <p className="mb-3 flex items-center gap-2 text-sm font-medium text-[#1b365d]"><MessageCircleHeart className="h-4 w-4" /> Pilih gejala atau ketik sendiri</p>
                <div className="flex flex-wrap gap-2">
                  {['Sakit kepala', 'Demam', 'Batuk & pilek', 'Pusing', 'Sesak napas'].map((symptom) => (
                    <span key={symptom} className="rounded-lg border border-[#c8dedd] bg-white px-3 py-2 text-xs text-slate-600">{symptom}</span>
                  ))}
                </div>
                <Link href={primaryHref} className="mt-4 flex min-h-11 items-center justify-between gap-3 rounded-lg border border-[#c8dedd] bg-white px-3 text-sm text-slate-600 transition hover:border-brand-500">
                  Ceritakan keluhanmu <Send className="h-4 w-4 shrink-0 text-[#1b365d]" />
                </Link>
              </div>
            </article>
            <article className="rounded-3xl border border-[#d8e9e9] bg-white p-6 sm:p-8">
              <h3 className="text-xl font-semibold text-[#1b365d]">Panduan tingkat urgensi</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Lihat kapan perlu mencari pertolongan dan kapan bisa memantau kondisi.</p>
              <div className="mt-6 space-y-2.5">
                {URGENCY_ORDER.map((level) => {
                  const meta = URGENCY_META[level];
                  return (
                    <div key={level} className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-3 text-sm ${meta.bgColor} ${meta.borderColor}`}>
                      <span className="flex items-center gap-2 font-medium text-slate-800"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`} />{meta.shortLabel}</span>
                      <span className="text-xs text-slate-600">{meta.timeframe}</span>
                    </div>
                  );
                })}
              </div>
            </article>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-3">
            {[
              { Icon: ClipboardList, title: 'Rekomendasi langkah', description: 'Dapatkan panduan tindakan yang jelas berdasarkan keluhanmu.' },
              { Icon: BookHeart, title: 'Catatan kesehatan', description: 'Pantau perkembangan gejala melalui diary harian.' },
              { Icon: FileCheck2, title: 'Persiapan konsultasi', description: 'Rangkum keluhan dan pertanyaan sebelum bertemu dokter.' },
            ].map(({ Icon, title, description }) => (
              <article key={title} className="rounded-2xl border border-[#d8e9e9] bg-white p-6">
                <span className="mb-4 inline-flex rounded-xl bg-[#e1f4f4] p-3 text-[#1b365d]"><Icon className="h-5 w-5" /></span>
                <h3 className="font-semibold text-[#1b365d]">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      {/* ======================== TINGKAT URGENSI (Slide 2) ======================== */}
      <section id="tingkat-urgensi" className="bg-[#f1faf6] scroll-mt-16">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-500">Empat Tingkat Urgensi</p>
            <h2 className="mt-3 text-3xl font-semibold text-brand-700 sm:text-4xl">Satu hasil yang jelas.</h2>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {URGENCY_ORDER.map((level) => {
              const meta = URGENCY_META[level];
              const Icon = LEVEL_ICONS[level];
              return (
                <div key={level} className="rounded-3xl border border-[#d8e9e9] bg-white p-5 shadow-[0_6px_20px_rgba(27,54,93,.10)] sm:p-7">
                  <div className={`inline-flex p-2.5 rounded-xl bg-[#e1f4f4] mb-3 sm:p-3 sm:mb-4 ${meta.level === 'darurat' ? 'text-danger' : 'text-brand-500'}`}>
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <h3 className="text-base font-bold text-brand-700 sm:text-lg">{meta.label}</h3>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed sm:mt-2 sm:text-sm">{meta.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="faq" className="bg-white scroll-mt-16">
        <div className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-20">
          <h2 className="mb-8 text-center text-3xl font-semibold text-brand-700">Pertanyaan umum</h2>
          <div className="divide-y divide-line rounded-2xl border border-line bg-white">
            {FAQS.map(({ q, a }) => (
              <details key={q} className="group px-5 py-4 sm:px-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-brand-700 [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <section className="bg-[#1b365d] px-5 py-16 text-center text-white sm:py-24">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Kamu tidak harus menghadapi kebingungan kesehatan sendirian.</h2>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-white/80 sm:text-base">Mulai dengan memahami apa yang kamu rasakan hari ini dan temukan langkah berikutnya bersama Medivue.</p>
          <Link href={primaryHref} className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-7 py-3 text-sm font-semibold text-[#1b365d] transition hover:bg-[#e1f4f4]">
            Mulai cek gejala <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}

'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, ArrowDown, BookOpen, Check, ChevronDown, ChevronRight, FileText, HeartPulse, History, MessageCircle, ShieldCheck } from 'lucide-react';
import { PSC_INFO_URL, URGENCY_META, URGENCY_ORDER } from '@/lib/urgency';

const start = '/auth?redirect=/checkin';
const wrap = 'mx-auto w-full max-w-6xl px-5 sm:px-8';
const split = wrap + ' grid scroll-mt-24 items-start gap-6 py-12 md:grid-cols-[.8fr_1.2fr] md:gap-16 md:py-20';
const heading = 'text-balance text-3xl font-semibold tracking-[-.035em] sm:text-4xl';
const eyebrow = 'mb-3 text-xs font-bold uppercase tracking-[.15em] text-teal-800';
const steps = [
  ['Ceritakan keluhan', 'Jawab enam pertanyaan singkat, mulai dari gejala utama hingga akses BPJS.'],
  ['Lihat tingkat urgensi', 'Baca hasil awal dan tanyakan hal yang masih membingungkan lewat chat.'],
  ['Siapkan langkah berikutnya', 'Catat perkembanganmu atau bawa ringkasan saat bertemu dokter.'],
];
const questions = [
  ['Apakah saya perlu akun untuk cek gejala?', 'Ya. Pilih “Mulai cek gejala”, lalu masuk atau daftar. Kalau ingin mencoba dulu, kamu bisa memilih jawaban di contoh chat tanpa membuat akun.'],
  ['Apa arti hasil cek gejala saya?', 'Hasilnya membantu kamu memahami seberapa cepat kamu perlu mencari bantuan. Hasil ini bisa keliru dan tidak menggantikan pemeriksaan dokter.'],
  ['Kalau saya keluar dari chat, bisa lanjut lagi?', 'Bisa, selama chat belum kamu akhiri. Buka Riwayat, pilih hasil cek gejala yang sesuai, lalu tekan “Lanjutkan chat”.'],
  ['Bagaimana cara menyimpan ringkasan untuk dokter?', 'Di akhir chat, pilih “Akhiri & Buat Surat Dokter”, lalu “Simpan & Selesai”. Kamu bisa membukanya lagi di menu Surat dokter. Isinya ringkasan keluhan, bukan surat keterangan resmi dari dokter.'],
  ['Bisakah saya menghapus catatan atau hasil cek gejala?', 'Bisa. Buka Catatan harian atau Riwayat, pilih catatan atau hasil yang ingin kamu hapus, lalu tekan “Hapus” dan konfirmasi.'],
  ['Apa yang harus saya lakukan dalam keadaan darurat?', 'Jangan menunggu hasil aplikasi. Segera ke IGD terdekat atau hubungi 119.'],
];

function Demo({items, prompt}: {items: string[], prompt: (value: string) => string}) {
  const [choice, setChoice] = useState('');
  return <>
    <div className="flex flex-wrap gap-2">{items.map(value =>
      <button key={value} aria-pressed={choice === value} onClick={() => setChoice(value)}
        className="min-h-11 rounded-full border border-[#91b7c8] px-3 text-sm font-medium hover:bg-brand-50 aria-pressed:border-teal-700 aria-pressed:bg-teal-50 aria-pressed:text-teal-900">
        {choice === value && <Check className="mr-1 inline" size={15}/>}{value}
      </button>)}</div>
    <p aria-live="polite" className="mt-4 text-sm leading-6 text-slate-600">{choice ? prompt(choice) : 'Coba pilih jawaban di atas. Contoh ini tidak disimpan.'}</p>
  </>;
}

function ChatPreview() {
  return <div className="relative mx-auto w-full max-w-[450px] rounded-[28px] border border-white bg-white/90 p-5 shadow-[0_24px_65px_-20px_#22577555] backdrop-blur-sm sm:p-7">
    <Image src="/dashboard-medivue.png" width={140} height={140} alt="" className="absolute -right-2 -top-10 w-20 sm:-right-5 sm:-top-14 sm:w-36" />
    <div className="mb-5 flex items-center gap-2 border-b border-slate-200 pb-4 font-semibold">
      <MessageCircle size={20} className="text-teal-700"/>Contoh chat
    </div>
    <p className="ml-auto w-fit rounded-2xl rounded-br-sm bg-[#274e7d] px-4 py-3 text-white">Kepalaku terasa sakit.</p>
    <p className="my-4 w-fit max-w-[94%] rounded-2xl rounded-bl-sm bg-[#ebf4f6] px-4 py-3">Sejak kapan kamu merasakan sakit kepala ini?</p>
    <Demo items={['Baru tadi pagi', 'Sejak kemarin']} prompt={value => value + '. Seberapa besar sakit kepala ini mengganggu aktivitasmu?'}/>
  </div>;
}

const features = [
  { name: 'Cek gejala', icon: HeartPulse, text: 'Pilih keluhan utama dan jawab pertanyaan singkat untuk memahami tingkat urgensi.' },
  { name: 'Catatan harian', icon: BookOpen, text: 'Pantau perubahan keluhan, durasi tidur, dan kebiasaan minum dari hari ke hari.' },
  { name: 'Riwayat', icon: History, text: 'Buka kembali hasil sebelumnya atau lanjutkan chat yang belum selesai.' },
  { name: 'Surat dokter', icon: FileText, text: 'Akhiri chat untuk menyusun ringkasan keluhan yang bisa dicetak atau disimpan sebagai PDF.' },
];

function Features() {
  const [index, setIndex] = useState(0);
  const current = features[index];
  return <section id="fitur" className="scroll-mt-20 bg-[#edf7f6]">
    <div className={wrap + ' grid items-center gap-7 py-12 md:grid-cols-[.85fr_1.15fr] md:gap-14 md:py-20'}>
      <div>
        <p className={eyebrow}>Fitur Medivue</p>
        <h2 className={heading}>Dari keluhan pertama sampai konsultasi.</h2>
        <div role="group" aria-label="Pilih contoh fitur" className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-1">
          {features.map(({ name, icon: Icon }, i) => <button key={name} aria-pressed={index === i} aria-controls="contoh" onClick={() => setIndex(i)}
            className="flex min-h-12 items-center gap-2 rounded-xl border border-[#cadedd] px-2 text-left text-sm font-medium hover:bg-white/60 aria-pressed:border-[#1b365d] aria-pressed:bg-[#1b365d] aria-pressed:text-white sm:gap-3 sm:px-4 sm:text-base md:border-transparent">
            <Icon className="size-5 shrink-0"/>{name}<ChevronRight className="ml-auto hidden size-4 md:block"/>
          </button>)}
        </div>
      </div>
      <div id="contoh" className="rounded-3xl border border-[#d2e6e4] bg-white p-5 shadow-[0_16px_36px_-22px_#24576b42] sm:p-9 md:min-h-[350px]">
        <div aria-live="polite">
          <div className="mb-3 flex items-center justify-between"><h3 className="text-xl font-semibold">{current.name}</h3><span className="text-xs text-slate-600">Data contoh</span></div>
          <p className="mb-5 leading-6 text-slate-600">{current.text}</p>
        </div>
        {index === 0 && <>
          <p className="mb-3 font-semibold">Apa yang paling terasa?</p>
          <Demo items={['Sakit kepala', 'Batuk', 'Mual']} prompt={value => 'Sejak kapan kamu mengalami ' + value.toLowerCase() + '?'}/>
        </>}
        {index === 1 && <><p className="font-medium">Tingkat keluhan · 7 hari</p>
          <div className="mt-3 flex justify-between gap-1">{[2,3,4,3,2,1,2].map((value,i) =>
            <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1 text-xs">
              {value}<span className="w-full max-w-7 rounded-t-md bg-teal-600" style={{height:value*14}}/>{['Sen','Sel','Rab','Kam','Jum','Sab','Min'][i]}
            </div>)}</div></>}
        {index === 2 && <ul>{[['Sakit kepala','Chat belum selesai'],['Batuk','Selesai']].map(([name,status]) =>
          <li key={name} className="flex flex-wrap justify-between gap-2 border-t border-slate-200 py-4 text-sm"><strong>{name}</strong><span className="text-teal-800">{status}</span></li>)}</ul>}
        {index === 3 && <div className="border-l-4 border-teal-600 bg-slate-50 p-4 text-sm leading-6">
          <strong className="mb-2 block">Ringkasan keluhan</strong>
          <p>Sakit kepala sejak kemarin, disertai mual.</p><p>Aktivitas sehari-hari cukup terganggu.</p>
        </div>}
      </div>
    </div>
  </section>;
}

export default function HomePage() {
  return <div className="bg-white text-[#18365d] [&_button]:cursor-pointer">
    <title>Medivue | Cek gejala dan pahami tingkat urgensi</title>
    <section className="relative isolate overflow-hidden">
      <Image src="/hero-medivue-figma.png" alt="" fill preload sizes="100vw" className="-z-10 object-cover"/>
      <div className={wrap + ' grid items-center gap-16 pb-16 pt-28 sm:pt-36 lg:min-h-[min(760px,96svh)] lg:grid-cols-[1.12fr_1fr] lg:pb-28 lg:pt-44'}>
        <div>
          <p className="mb-5 flex items-center gap-2 text-sm font-semibold text-teal-800"><HeartPulse size={21}/>Pendamping kesehatan berbasis AI</p>
          <h1 className="text-balance text-[clamp(2.1rem,4.35vw,3.85rem)] font-semibold leading-[1.09] tracking-[-.05em]">Bingung harus ke IGD, dokter, atau <span className="text-[#087875]">istirahat di rumah?</span></h1>
          <p className="mt-5 max-w-lg text-pretty leading-7 text-slate-700 sm:text-lg">Jawab enam pertanyaan singkat. Medivue membantu memahami seberapa mendesak keluhanmu dan apa yang bisa kamu lakukan selanjutnya.</p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href={start} className="inline-flex min-h-13 items-center justify-center gap-3 rounded-full bg-[#193963] px-6 font-semibold text-white transition hover:bg-[#285687] max-sm:w-full">Mulai cek gejala <ArrowRight size={19}/></Link>
            <a href="#cara-kerja" className="inline-flex min-h-11 items-center justify-center gap-2 font-semibold hover:underline max-sm:w-full">Lihat cara kerja <ArrowDown size={17}/></a>
          </div>
          <p className="mt-2 text-sm text-slate-600 max-sm:text-center">Perlu akun · Hasil awal bukan diagnosis medis.</p>
        </div>
        <ChatPreview/>
      </div>
    </section>
    <section id="cara-kerja" className={wrap + ' scroll-mt-20 py-12 sm:py-20'}>
      <p className={eyebrow}>Cara kerja</p>
      <h2 className={heading}>Tiga langkah untuk mulai.</h2>
      <ol className="mt-8 grid gap-6 md:grid-cols-3 md:gap-0">
        {steps.map(([title,text],i) => <li key={title} className="relative flex gap-4 md:block md:pr-8">
          {i<2 && <span aria-hidden className="absolute left-5 top-11 h-[calc(100%-1.5rem)] border-l border-dashed border-teal-600/50 md:left-12 md:top-5 md:h-0 md:w-[calc(100%-3.5rem)] md:border-t"/>}
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#dbf4ed] font-bold text-teal-800">0{i+1}</span>
          <div><h3 className="mb-2 text-lg font-semibold md:mt-4">{title}</h3><p className="leading-6 text-slate-600">{text}</p></div>
        </li>)}
      </ol>
    </section>
    <Features/>
    <section id="tingkat-urgensi" className={split}>
      <div>
        <p className={eyebrow}>Empat tingkat urgensi</p>
        <h2 className={heading}>Kapan perlu mencari bantuan?</h2>
        <p className="mt-4 leading-7 text-slate-600">Jika kondisinya darurat, jangan menunggu hasil aplikasi.</p>
        <a href={PSC_INFO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4">Info layanan 119 <ArrowRight size={16} className="-rotate-45"/></a>
      </div>
      <ul className="divide-y divide-slate-200">{URGENCY_ORDER.map(level => {
        const meta = URGENCY_META[level];
        return <li key={level} className="flex gap-4 py-4 first:pt-0">
          <span className={'mt-2 size-3 shrink-0 rounded-full ' + meta.dotClass}/>
          <div><h3 className="font-semibold">{meta.label}</h3><p className="mt-1 leading-6 text-slate-600">{meta.description}</p></div>
        </li>;
      })}</ul>
    </section>
    <section className="bg-[#eff5fc]">
      <div className={wrap + ' flex flex-wrap items-center gap-4 py-8 md:flex-nowrap md:gap-7'}>
        <ShieldCheck size={44} className="shrink-0 text-brand-700"/>
        <div className="max-w-2xl"><h2 className="text-xl font-semibold">Bagaimana data kamu digunakan?</h2>
          <p className="mt-2 leading-6 text-slate-700">Medivue menggunakan keluhan yang kamu ceritakan untuk menyusun hasil cek gejala. Kamu bisa melihat dan menghapus hasilnya kapan saja di menu Riwayat.</p></div>
        <Link href="/privasi" className="inline-flex min-h-11 shrink-0 items-center gap-2 font-semibold hover:underline md:ml-auto">Baca kebijakan privasi <ArrowRight size={17}/></Link>
      </div>
    </section>
    <section id="faq" className={split}>
      <div><p className={eyebrow}>FAQ</p><h2 className={heading}>Pertanyaan umum</h2></div>
      <div className="divide-y divide-slate-200">{questions.map(([question,answer]) =>
        <details key={question} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">{question}<ChevronDown className="size-5 shrink-0 group-open:rotate-180"/></summary>
          <p className="pb-5 leading-7 text-slate-600">{answer}</p>
        </details>)}</div>
    </section>
    <section className="bg-[#193963] text-white">
      <div className={wrap + ' flex flex-wrap items-center justify-between gap-6 py-12 sm:py-16'}>
        <h2 className={heading}>Apa yang kamu rasakan hari ini?</h2>
        <Link href={start} className="inline-flex min-h-13 items-center gap-3 rounded-full bg-[#def7ee] px-6 font-semibold text-[#193963] hover:bg-white">Mulai cek gejala <ArrowRight size={19}/></Link>
      </div>
    </section>
  </div>;
}

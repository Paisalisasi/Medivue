'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, ChevronRight, CircleHelp, Ellipsis, FileText, History, House, LogOut, X } from 'lucide-react';
import UserAvatar from '@/components/organisms/profile/UserAvatar';
import { useAuth } from '@/hooks/useAuth';
import { pendingKeys } from '@/lib/storage';
import { getDisplayName } from '@/lib/displayName';

export default function Sidebar() {
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const name = getDisplayName(user);
  const help = useRef<HTMLDialogElement>(null);
  const more = useRef<HTMLDivElement>(null);
  const logoutDialog = useRef<HTMLDialogElement>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  function askLogout() {
    if (leaving || !user) return;
    more.current?.hidePopover();
    const unsaved = !window.dispatchEvent(new Event('medivue:check-unsaved', {cancelable:true}));
    setHasDraft(unsaved || pendingKeys(user.id).length > 0);
    setLogoutFailed(false);
    logoutDialog.current?.showModal();
  }
  async function logout() {
    if (leaving) return;
    setLeaving(true);
    setLogoutFailed(false);
    try { await signOut(hasDraft); }
    catch { setLogoutFailed(true); }
    finally { setLeaving(false); }
  }
  const avatar = <UserAvatar className="lg:size-9" />;

  return (
    <aside className="flex flex-col border-b border-[#e0e9f3] bg-white print:hidden lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-0">
      <div className="flex items-center justify-between gap-3 py-3 pr-2 pl-4 sm:pr-6 sm:pl-8 lg:block lg:px-2 lg:pt-7">
        <Link href="/dashboard" className="shrink-0">
          <Image src="/logo.svg" alt="Medivue" width={136} height={40} className="w-24 min-[375px]:w-28 lg:mx-auto lg:w-34" />
          <span className="mt-3 hidden text-center text-[8px] font-semibold lg:block">AI Health Navigation &amp; Wellbeing Companion</span>
        </Link>
        <div className="flex min-w-0 items-center gap-1 lg:hidden">
          <Link href="/profile" aria-label={'Buka profil ' + name} aria-current={pathname === '/profile' ? 'page' : undefined}
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-full px-1.5 text-sm font-semibold hover:bg-blue-50 aria-[current=page]:bg-blue-50">
            {avatar}
            <span className="max-w-28 truncate">{name.split(/\s+/)[0]}</span>
            <ChevronRight aria-hidden="true" size={16} className="shrink-0" />
          </Link>
          <button type="button" popoverTarget="dashboard-more" aria-label="Menu lainnya"
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-slate-100">
            <Ellipsis size={22} />
          </button>
          <div ref={more} id="dashboard-more" popover="auto"
            className="absolute inset-auto top-15 right-4 m-0 w-48 rounded-2xl border border-slate-200 bg-white p-1.5 text-sm font-medium text-[#1b365d] shadow-lg sm:right-8">
            <button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 hover:bg-blue-50"
              onClick={() => { more.current?.hidePopover(); help.current?.showModal(); }}>
              <CircleHelp size={18} />Pusat bantuan
            </button>
            <button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-red-600 hover:bg-red-50"
              aria-haspopup="dialog" onClick={askLogout}>
              <LogOut size={18} />Keluar
            </button>
          </div>
        </div>
      </div>
      <nav aria-label="Menu dashboard" className="fixed inset-x-0 bottom-0 z-30 grid h-[var(--dashboard-nav)] grid-cols-4 border-t border-[#dce6f1] bg-white pb-[env(safe-area-inset-bottom,0px)] text-xs font-medium text-[#526984] shadow-[0_-4px_20px_rgba(27,54,93,0.05)] lg:static lg:mt-4 lg:flex lg:h-auto lg:flex-col lg:gap-2 lg:border-0 lg:pb-0 lg:text-[15px] lg:text-[#1b365d] lg:shadow-none">
        {[
          { label: 'Beranda', href: '/dashboard', icon: House },
          { label: 'Catatan harian', short: 'Catatan', href: '/diary', icon: BookOpen },
          { label: 'Riwayat', href: '/history', icon: History },
          { label: 'Surat dokter', short: 'Surat', href: '/letters', icon: FileText },
        ].map(({ label, short, href, icon: Icon }) => (
          <Link key={href} href={href} aria-label={label} aria-current={pathname === href ? 'page' : undefined}
            className="group flex flex-col items-center justify-center gap-1 transition-colors hover:bg-blue-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 aria-[current=page]:font-semibold aria-[current=page]:text-[#1b365d] lg:flex-row lg:justify-start lg:gap-4 lg:py-3 lg:pl-6 lg:aria-[current=page]:ml-6 lg:aria-[current=page]:rounded-l-md lg:aria-[current=page]:border-l-4 lg:aria-[current=page]:bg-[#eff5fc]">
            <span className="grid h-8 w-14 place-items-center rounded-full transition-colors max-lg:group-aria-[current=page]:bg-[#1b365d] max-lg:group-aria-[current=page]:text-white lg:size-auto">
              <Icon aria-hidden="true" size={21} />
            </span>
            {short ? <><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{label}</span></> : label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto hidden space-y-6 px-2 pt-10 pb-8 lg:block">
        <Link href="/profile" aria-current={pathname === '/profile' ? 'page' : undefined}
          className="flex items-center gap-2 rounded-xl px-1 py-3 hover:bg-blue-50 aria-[current=page]:bg-[#eff5fc] aria-[current=page]:text-blue-800">
          {avatar}
          <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{name}</strong><span className="block truncate text-[11px]">{user?.email}</span></span>
          <ChevronRight aria-hidden="true" size={16} className="shrink-0" />
        </Link>
        <button className="flex w-full items-center gap-3 rounded-xl bg-[#1b365d] px-4 py-3 hover:bg-brand-700" onClick={() => help.current?.showModal()}>
          <CircleHelp className="text-white" size={20} /><span className="text-white">Pusat bantuan</span>
        </button>
        <button aria-haspopup="dialog" onClick={askLogout} className="flex w-full items-center gap-3 rounded-xl border border-red-500 px-4 py-3 text-red-600 hover:bg-red-50">
          <LogOut size={20} />Keluar
        </button>
      </div>
      <dialog ref={logoutDialog} aria-labelledby="logout-title" aria-describedby="logout-description"
        onCancel={event => { if (leaving) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-white p-6 text-[#1b365d] shadow-xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm">
        <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-rose-50 text-rose-700"><LogOut size={22} /></span>
        <h2 id="logout-title" className="text-xl font-semibold">Yakin mau keluar dari akun?</h2>
        <div id="logout-description" className="mt-2 space-y-2 text-sm leading-6 text-slate-600">
          <p>Kamu perlu masuk lagi untuk membuka dashboard dan riwayat kesehatanmu.</p>
          {hasDraft && <p className="font-medium text-amber-800">Draf dan perubahan yang belum disimpan atau disinkronkan akan hilang dari perangkat ini.</p>}
        </div>
        {logoutFailed && <p role="alert" className="mt-3 text-sm text-red-700">Gagal keluar. Periksa koneksi lalu coba lagi.</p>}
        <div className="mt-6 flex flex-col gap-3 text-sm font-semibold sm:flex-row">
          <button disabled={leaving} className="min-h-11 flex-1 rounded-xl border border-brand-200 px-3 hover:bg-blue-50"
            onClick={() => logoutDialog.current?.close()}>Batal</button>
          <button disabled={leaving} className="min-h-11 flex-1 rounded-xl bg-rose-700 px-3 text-white hover:bg-rose-800 disabled:opacity-60"
            onClick={logout}>{leaving ? 'Sedang keluar…' : 'Ya, keluar'}</button>
        </div>
      </dialog>
      <dialog ref={help} aria-labelledby="help-title" className="m-auto max-w-[min(90vw,440px)] rounded-2xl p-6 text-brand-900 backdrop:bg-black/40">
        <form method="dialog" className="flex items-center justify-between">
          <h2 id="help-title" className="text-xl font-semibold">Pusat bantuan</h2>
          <button aria-label="Tutup" className="p-2"><X /></button>
        </form>
        <p className="mt-4">Pilih “Mulai cek gejala” untuk mengisi enam langkah pemeriksaan. Hasil yang sudah tersimpan bisa kamu buka lagi di Riwayat.</p>
        <p className="mt-3">Untuk menyiapkan konsultasi, buka ringkasan keluhan di Surat dokter. Kamu bisa mencatat perkembangan gejala di Catatan harian.</p>
      </dialog>
    </aside>
  );
}

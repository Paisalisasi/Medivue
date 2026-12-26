'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Logo from '@/components/atoms/brand/Logo';
import { useAuth } from '@/hooks/useAuth';
import { Menu, X, ArrowRight, BookHeart, LayoutDashboard, LogIn, UserRound } from 'lucide-react';

const PUBLIC_LINKS = [
  { href: '/', label: 'Beranda', icon: null },
  { href: '/#cara-kerja', label: 'Cara kerja', icon: null },
  { href: '/#fitur', label: 'Fitur', icon: null },
  { href: '/#faq', label: 'FAQ', icon: null },
];

const APP_LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/diary', label: 'Diary', icon: BookHeart },
];

export default function Navbar() {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const isLanding = pathname === '/';
  const isAuthPage = pathname.startsWith('/auth');
  const isCheckin = pathname.startsWith('/checkin');
  const isAppPage = Boolean(user) && !isLanding && !isAuthPage;
  const navLinks = isAppPage ? APP_LINKS : PUBLIC_LINKS;
  const [scrolled, setScrolled] = useState(false);

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('/');
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      if (!isLanding) return;
      const current = PUBLIC_LINKS.filter(({ href }) => {
        const section = document.getElementById(href.slice(2));
        return section && section.getBoundingClientRect().top <= 140;
      });
      setActive(current.at(-1)?.href ?? '/');
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isLanding]);

  return (
    <header
      data-global-navbar
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          document.getElementById('menu-toggle')?.focus();
        }
      }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      className={`${isLanding ? 'fixed px-3 pt-3 sm:px-6 sm:pt-5' : 'sticky'} top-0 z-40 w-full transition-all duration-300 ${
        !isLanding
          ? 'border-b border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-xl'
          : 'bg-transparent'
      }`}
    >
      <div className={`mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8 md:h-[4.25rem] ${isLanding ? `rounded-full border border-white/60 backdrop-blur-xl ${scrolled ? 'bg-white/95 shadow-md' : 'bg-white/80 shadow-sm'}` : ''}`}>
        <Link href={isAppPage ? '/dashboard' : '/'} aria-label="Medivue beranda" className="shrink-0">
          <span className="md:hidden"><Logo size="sm" /></span>
          <span className="hidden md:inline-flex"><Logo size="md" /></span>
        </Link>

        {!isAuthPage && !isCheckin && (
          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
            {navLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={(isLanding ? active : pathname) === href ? 'page' : undefined}
                className={`inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition ${
                  (isLanding ? active : pathname) === href
                    ? 'border-brand-500 text-brand-700'
                    : 'border-transparent text-slate-700 hover:border-brand-500/40 hover:text-brand-700'
                }`}
              >
                {Icon && <Icon className="h-4 w-4" />}
                {label}
              </Link>
            ))}
          </nav>
        )}

        {!isAuthPage && !isLoading && (
          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <>
                {!isCheckin && (
                  <Link
                    href={isLanding ? '/dashboard' : '/checkin'}
                    className={`${isLanding ? 'inline-flex' : 'hidden md:inline-flex'} min-h-11 items-center gap-2 rounded-full bg-brand-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 md:px-5 md:text-sm`}
                  >
                    {isLanding ? 'Dashboard' : 'Cek gejala'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
                {!isLanding && (
                  <Link
                    href="/profile"
                    aria-label="Buka profil saya"
                    aria-current={pathname === '/profile' ? 'page' : undefined}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition ${
                      pathname === '/profile'
                        ? 'border-brand-500 bg-brand-50 text-brand-700'
                        : 'border-line bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700'
                    }`}
                  >
                    <UserRound className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden md:inline">Profil</span>
                  </Link>
                )}
              </>
            ) : (
              <>
                <Link href="/auth" className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-brand-700 transition hover:bg-white/75 md:text-sm">
                  <LogIn className="hidden h-4 w-4 sm:block" aria-hidden="true" />
                  Masuk
                </Link>
                <button id="menu-toggle" aria-label={open ? "Tutup menu" : "Buka menu"} aria-expanded={open} aria-controls="mobile-menu"
                  onClick={() => setOpen(!open)} className="grid size-11 place-items-center rounded-full bg-brand-50 text-brand-700 md:hidden">
                  {open ? <X size={20}/> : <Menu size={20}/>}
                </button>
                <Link href="/auth?redirect=/checkin" className="hidden min-h-11 items-center gap-1.5 rounded-full bg-[#1b365d] lg:inline-flex px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 md:px-5 md:text-sm">
                  Mulai cek gejala
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        )}
      </div>
      {open && <nav id="mobile-menu" aria-label="Menu seluler" className="absolute inset-x-3 top-full mt-2 rounded-2xl bg-white p-3 shadow-xl md:hidden">
        {PUBLIC_LINKS.map(({href,label}) => <Link key={href} href={href} onClick={() => setOpen(false)}
          className="block rounded-xl px-4 py-3 font-medium text-brand-700 hover:bg-brand-50">{label}</Link>)}
        <Link href="/auth?redirect=/checkin" className="block rounded-xl bg-[#1b365d] px-4 py-3 text-white">Mulai cek gejala</Link>
      </nav>}
    </header>
  );
}

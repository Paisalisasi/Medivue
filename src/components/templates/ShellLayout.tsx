'use client';

import React from 'react';
import { PageSkeleton } from '@/components/atoms/Skeleton';
import { usePathname, useRouter } from 'next/navigation';
import Navbar from '@/components/organisms/layout/Navbar';
import Footer from '@/components/organisms/layout/Footer';
import BottomNav from '@/components/organisms/layout/BottomNav';
import FAB from '@/components/organisms/ui/FAB';
import { useAuth } from '@/hooks/useAuth';
import Sidebar from '@/components/organisms/layout/Sidebar';
import AuthGuard from '@/components/organisms/auth/AuthGuard';

/** Route prefixes yang tampil tanpa Navbar/Footer/BottomNav global */
const FULLSCREEN_ROUTES = ['/dashboard', '/diary', '/history', '/letters', '/profile'];

/** Route yang tetap memakai shell global, tetapi tanpa Footer */
const NO_FOOTER_ROUTES = ['/auth'];

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isLoading } = useAuth();
  const router = useRouter();
  React.useEffect(() => {
    if (pathname === '/' && user) router.replace('/dashboard');
  }, [user, pathname, router]);
  if (pathname === '/' && (isLoading || user)) return <PageSkeleton label="Memeriksa sesi" />;
  if (pathname === '/checkin') return <main>{children}</main>;

  const isFullscreen = FULLSCREEN_ROUTES.some((route) => pathname?.startsWith(route));
  const hideFooter = NO_FOOTER_ROUTES.some((route) => pathname?.startsWith(route));
  const isAuthPage = pathname.startsWith('/auth');

  if (isFullscreen) {
    return (
      <AuthGuard>
        <div className="min-h-dvh bg-[#eff5fc] text-[#1b365d] [--dashboard-nav:calc(4.5rem+env(safe-area-inset-bottom,0px))] pb-[var(--dashboard-nav)] lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:[--dashboard-nav:0px] print:block print:bg-white print:pb-0">
          <Sidebar />
          <main className={pathname === '/profile'
            ? 'min-w-0 bg-white lg:border-l lg:border-brand-100'
            : 'mx-auto w-full min-w-0 max-w-[1350px] px-4 py-6 sm:px-8 sm:py-8 print:p-0'}>
            {children}
          </main>
        </div>
      </AuthGuard>
    );
  }

  // Bottom nav hanya untuk pengguna login dan tidak tampil di landing page.
  const showBottomNav = Boolean(user) && pathname !== '/' && !isAuthPage;

  return (
    <>
      {!isAuthPage && <Navbar />}
      <div
        data-shell-content
        className={`flex flex-1 flex-col ${
          showBottomNav ? 'pb-[calc(6.25rem+env(safe-area-inset-bottom))] md:pb-0' : ''
        }`}
      >
        <main className="flex-1">{children}</main>
        {!hideFooter && <Footer />}
      </div>
      {showBottomNav && <BottomNav />}
      {!isAuthPage && pathname !== '/' && pathname !== '/privasi' && <FAB />}
    </>
  );
}

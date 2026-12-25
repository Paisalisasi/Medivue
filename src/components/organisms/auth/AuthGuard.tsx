'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PageSkeleton } from '@/components/atoms/Skeleton';
import { useAuth } from '@/hooks/useAuth';
import AvatarProvider from '@/components/organisms/profile/AvatarProvider';

interface Props {
  children: React.ReactNode;
}

/**
 * Guard untuk halaman yang wajib login.
 *
 * - Saat sesi masih diperiksa, tampilkan state loading agar konten privat
 *   tidak sempat berkedip.
 * - Jika tidak ada user, arahkan ke /auth dengan parameter redirect agar
 *   pengguna kembali ke halaman asal setelah berhasil masuk.
 */
export default function AuthGuard({ children }: Props) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isLoading || user) return;

    const target = pathname && pathname !== '/auth' ? pathname : '/dashboard';
    router.replace(`/auth?redirect=${encodeURIComponent(target)}`);
  }, [isLoading, user, pathname, router]);

  if (isLoading || !user) {
    return <PageSkeleton label="Memeriksa sesi" />;
  }

  return <AvatarProvider key={user.id}>{children}</AvatarProvider>;
}

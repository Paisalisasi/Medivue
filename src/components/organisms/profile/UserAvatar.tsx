'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { getDisplayName } from '@/lib/displayName';
import { useAvatar } from './useAvatar';

export default function UserAvatar({className = ''}: {className?: string}) {
  const { user } = useAuth();
  const { photo } = useAvatar();
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  return (
    <span aria-hidden="true" className={'grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[#1b365d] text-sm font-semibold text-white ' + className}>
      {photo && photo !== failedPhoto ? (
        <Image unoptimized src={photo} alt="" width={36} height={36} referrerPolicy="no-referrer"
          onError={() => setFailedPhoto(photo)} className="size-full object-cover" />
      ) : getDisplayName(user).charAt(0).toUpperCase()}
    </span>
  );
}

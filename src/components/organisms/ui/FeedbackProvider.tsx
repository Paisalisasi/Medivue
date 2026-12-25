'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { CheckCircle2, X } from 'lucide-react';
import { FeedbackContext, type FeedbackPosition } from '@/contexts/FeedbackContext';

type Notice = { message: string; destination: string; position: FeedbackPosition };

export default function FeedbackProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [notice, setNotice] = useState<Notice | null>(null);
  const shown = useRef<Notice | null>(null);
  const notify = useCallback((message: string, destination: string, position: FeedbackPosition = 'corner') => {
    setNotice({ message, destination, position });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const atDestination = pathname === notice.destination;
    if (!atDestination && shown.current !== notice) return;
    shown.current = notice;
    const duration = notice.position === 'center' ? 2000 : 6500;
    const timeout = setTimeout(() => setNotice(null), atDestination ? duration : 0);
    return () => clearTimeout(timeout);
  }, [notice, pathname]);

  const visible = notice?.destination === pathname ? notice : null;
  return (
    <FeedbackContext.Provider value={notify}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[110] flex justify-center sm:left-auto sm:right-6 print:hidden">
        <div role="status" aria-live="polite" aria-atomic="true">
          {visible?.position === 'center' && (
            <div className="fixed inset-0 grid place-items-center bg-slate-950/15">
              <div className="flex flex-col items-center gap-3 rounded-3xl bg-white px-10 py-7 shadow-xl">
                <CheckCircle2 aria-hidden="true" className="size-16 rounded-full bg-emerald-50 p-3 text-emerald-600" />
                <p className="text-lg font-semibold text-[#1b365d]">{visible.message}</p>
              </div>
            </div>
          )}
          {visible?.position === 'corner' && (
            <div className="pointer-events-auto flex max-w-sm items-center gap-3 rounded-2xl border border-emerald-200 bg-white py-2 pl-3 pr-1.5 shadow-lg">
              <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-700" />
              <p className="text-sm font-semibold text-slate-800">{visible.message}</p>
              <button type="button" aria-label="Tutup notifikasi" onClick={() => setNotice(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </FeedbackContext.Provider>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { CheckCircle2, X } from 'lucide-react';
import { FeedbackContext } from '@/contexts/FeedbackContext';

type Notice = { message: string; destination: string };

export default function FeedbackProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [notice, setNotice] = useState<Notice | null>(null);
  const shown = useRef<Notice | null>(null);
  const notify = useCallback((message: string, destination: string) => {
    setNotice({ message, destination });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const atDestination = pathname === notice.destination;
    if (!atDestination && shown.current !== notice) return;
    shown.current = notice;
    const timeout = setTimeout(() => setNotice(null), atDestination ? 6500 : 0);
    return () => clearTimeout(timeout);
  }, [notice, pathname]);

  const visible = notice?.destination === pathname ? notice : null;
  return (
    <FeedbackContext.Provider value={notify}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[110] flex justify-center sm:left-auto sm:right-6 print:hidden">
        <div role="status" aria-live="polite" aria-atomic="true">
          {visible && (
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

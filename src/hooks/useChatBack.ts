'use client';

import { useEffect, useRef, type RefObject } from 'react';

// Keep Back on the same chat URL until the user decides whether to leave.
export function useChatBack(sessionId: string, dialog: RefObject<HTMLDialogElement | null>) {
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    const url = location.href;
    const arm = () => history.pushState({...history.state, medivueChat: sessionId}, '', url);
    if (history.state?.medivueChat !== sessionId) arm();

    function back() {
      if (location.href !== url || history.state?.medivueChat === sessionId) return;
      const done = pending.current;
      if (done) {
        pending.current = null;
        done();
        return;
      }
      // Replace the forward entry consumed by Back, without growing the stack.
      arm();
      if (dialog.current?.open) dialog.current.close();
      else dialog.current?.showModal();
    }
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [sessionId, dialog]);

  // Consume the extra entry before a confirmed exit, reset or completed letter.
  return (action: () => void) => {
    if (pending.current) return;
    if (history.state?.medivueChat !== sessionId) return action();
    pending.current = action;
    history.back();
  };
}

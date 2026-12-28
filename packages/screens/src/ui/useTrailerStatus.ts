import { useEffect, useRef, useState } from 'react';

/** A trailer that has not started by then (removed, blocked, no internet) is said to be unavailable. */
const START_TIMEOUT_MS = 15_000;
/** How long "not available" stays before the details come back. */
const MESSAGE_MS = 3000;

/** The full-screen trailer's state: what the player reports, the 15 s it has to start, and closing after a failure. */
export function useTrailerStatus(onClose: () => void) {
  const [status, setStatus] = useState<'loading' | 'playing' | 'failed'>('loading');
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (status === 'playing') return;
    const timer = setTimeout(
      () => (status === 'failed' ? close.current() : setStatus('failed')),
      status === 'failed' ? MESSAGE_MS : START_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [status]);

  return {
    failed: status === 'failed',
    report(event: string) {
      if (event === 'playing') setStatus((now) => (now === 'failed' ? now : 'playing'));
      else if (event === 'failed') setStatus('failed');
      else if (event === 'ended') close.current();
    },
  };
}

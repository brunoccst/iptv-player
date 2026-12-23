/** The longest a waiter is held: the app may open on a screen that lists nothing (DECISIONS.md#d-261). */
export const HOME_WAIT_MS = 20_000;

/** Holds work back until Home has its first rows (DECISIONS.md#d-261). */
export function createHomeGate() {
  let open: () => void = () => undefined;
  const next = () => new Promise<void>((resolve) => (open = resolve));
  let shown = next();
  return {
    /** The first rows answered. */
    shown: () => open(),
    wait(): Promise<void> {
      const current = shown;
      return new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, HOME_WAIT_MS);
        // A wait alone does not keep Node (tests, desktop) running.
        (timer as { unref?: () => void }).unref?.();
        void current.then(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    },
    /** Another profile or login: its rows are still to come. Whoever waited for the old ones goes on. */
    reset() {
      open();
      shown = next();
    },
  };
}

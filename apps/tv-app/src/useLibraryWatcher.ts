import { useEffect, useRef } from 'react';
import { isLibraryProcessing, libraryRowsStale } from '@iptv/shared';
import { navStore, stores } from './appContext';
import { useLibrary, useSession } from './hooks';

// Short enough that the per-kind progress on Home moves visibly.
const POLL_MS = 2000;

/**
 * Polls library status while it is unknown, empty or processing; when an update ends or an empty library fills,
 * invalidates cached pages and bumps `libraryRevision` so rows reload. Same rule as the web LibraryBanner (DECISIONS.md#d-025). Returns `processing`.
 */
export function useLibraryWatcher(): boolean {
  const offline = useSession((s) => s.offline);
  const statuses = useLibrary((s) => s.status.data);
  const syncing = useLibrary((s) => s.syncing);
  const processing = isLibraryProcessing(statuses) || syncing;
  const empty = !!statuses && statuses.every((status) => status.masterCount === 0);
  const waiting = processing || !statuses || empty;
  // Rows shown while the status was still unknown (a start, D-121) are already the saved library's: only an update or
  // an empty library make them stale.
  const stale = processing || empty;
  const wasStale = useRef(false);

  useEffect(() => {
    if (offline) return;
    void stores.library.getState().refreshStatus();
    if (!waiting) return;
    const timer = setInterval(() => void stores.library.getState().refreshStatus(), POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, offline]);

  useEffect(() => {
    if (wasStale.current && !stale) {
      // Rows stay as they are after an update that changed no title (DECISIONS.md#d-260).
      if (libraryRowsStale(stores.library.getState().status.data)) {
        stores.library.getState().invalidate();
        navStore.getState().bumpLibrary();
      }
      // A better copy of a movie on My List is announced (DECISIONS.md#d-176).
      void stores.watchlist.getState().recheckQuality();
      // So is a new season of a watched series (DECISIONS.md#d-234).
      const profileId = stores.session.getState().activeProfileId;
      if (profileId) void stores.newSeasons.getState().check(profileId);
    }
    wasStale.current = stale;
  }, [stale]);

  return processing;
}

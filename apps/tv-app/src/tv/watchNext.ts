import { useEffect } from 'react';
import { AppState } from 'react-native';
import {
  appLog,
  continueSlots,
  episodeTarget,
  isCompleted,
  MIN_RESUME_SECONDS,
  nextEpisodeResolver,
  progressDetails,
  type Episode,
  type ProgressDto,
} from '@iptv/shared';
import { createStore } from 'zustand/vanilla';
import { TvMedia, type WatchNextEntry, type WatchNextRow } from '../../modules/tv-media';
import { api, navStore, stores } from '../appContext';
import { playFromContinue } from '../navigation/navStore';

/** At most this many titles in the system row; Google TV shows only the newest few anyway (D-147). */
export const WATCH_NEXT_LIMIT = 10;
/** Saves arrive every few seconds while a title plays; the system row follows a little later (D-147). */
export const WATCH_NEXT_DELAY_MS = 10_000;

/**
 * One system row entry per title: the profile, the kind and the item, so a click finds it again (D-147). A next-episode
 * entry adds the episode it offers to the finished one it follows (D-258); ids without it are titles in progress.
 */
export function watchNextId(profileId: string, entry: Pick<ProgressDto, 'kind' | 'itemId'>, nextEpisodeId?: string): string {
  return JSON.stringify([profileId, entry.kind, entry.itemId, ...(nextEpisodeId ? [nextEpisodeId] : [])]);
}

export function parseWatchNextId(id: string): { profileId: string; kind: string; itemId: string; nextEpisodeId?: string } | null {
  try {
    const parsed: unknown = JSON.parse(id);
    if (Array.isArray(parsed) && (parsed.length === 3 || parsed.length === 4) && parsed.every((part) => typeof part === 'string')) {
      const [profileId, kind, itemId, nextEpisodeId] = parsed as [string, string, string, string?];
      return { profileId, kind, itemId, ...(nextEpisodeId ? { nextEpisodeId } : {}) };
    }
  } catch {
    // Not one of ours.
  }
  return null;
}

/** An episode list the device already has, or null; the row never asks the provider for one (D-258). */
export type SavedSeries = (seriesId: string) => Promise<{ seasons: { number: number; episodes: Episode[] }[] } | null>;

/**
 * The active profile's Continue Watching, newest first, as the system row shows it: movies and episodes in progress, and
 * the next episode of a series whose newest episode was finished (D-245, D-258), unless removed from Home (`hidden`).
 */
export async function watchNextEntries(
  items: ProgressDto[],
  profileId: string,
  hidden: string[] = [],
  savedSeries: SavedSeries = async () => null,
): Promise<WatchNextEntry[]> {
  const nextAfter = nextEpisodeResolver(items);
  const entries: WatchNextEntry[] = [];
  for (const { progress: p, upNext } of continueSlots(items, hidden, Number.POSITIVE_INFINITY)) {
    if (entries.length === WATCH_NEXT_LIMIT) break;
    if (p.kind !== 'movie' && p.kind !== 'episode') continue;
    const base = {
      type: p.kind === 'episode' ? ('episode' as const) : ('movie' as const),
      title: p.title,
      posterUrl: p.posterUrl?.trim() || null,
      lastEngagementMs: Date.parse(p.updatedAt) || 0,
    };
    if (upNext) {
      const series = await savedSeries(p.seriesId!);
      const episode = series ? nextAfter(p, series) : null;
      if (!episode) continue;
      entries.push({
        ...base,
        id: watchNextId(profileId, p, episode.id),
        season: episode.seasonNumber,
        episode: episode.episodeNumber,
        positionMs: 0,
        durationMs: 0,
        next: true,
      });
    } else if (p.durationSeconds > 0) {
      entries.push({
        ...base,
        id: watchNextId(profileId, p),
        season: p.kind === 'episode' ? p.seasonNumber : null,
        episode: p.kind === 'episode' ? p.episodeNumber : null,
        positionMs: Math.round(p.positionSeconds * 1000),
        durationMs: Math.round(p.durationSeconds * 1000),
      });
    }
  }
  return entries;
}

export interface WatchNextPlan {
  insert: WatchNextEntry[];
  update: { rowId: number; entry: WatchNextEntry }[];
  remove: number[];
}

/**
 * What to change in the system row so it shows `entries`. A row the person removed on the home screen (no longer
 * browsable) stays removed until the title is watched again; then it comes back as a new row (D-147).
 */
export function watchNextPlan(entries: WatchNextEntry[], rows: WatchNextRow[]): WatchNextPlan {
  const wanted = new Map(entries.map((entry) => [entry.id, entry]));
  const plan: WatchNextPlan = { insert: [], update: [], remove: [] };
  const kept = new Set<string>();
  for (const row of rows) {
    const entry = row.id ? wanted.get(row.id) : undefined;
    if (!entry || kept.has(entry.id)) {
      plan.remove.push(row.rowId);
      continue;
    }
    kept.add(entry.id);
    if (!row.browsable) {
      if (row.lastEngagementMs >= entry.lastEngagementMs) continue;
      plan.remove.push(row.rowId);
      plan.insert.push(entry);
    } else if (row.lastEngagementMs !== entry.lastEngagementMs || row.positionMs !== entry.positionMs) {
      plan.update.push({ rowId: row.rowId, entry });
    }
  }
  for (const entry of entries) if (!kept.has(entry.id)) plan.insert.push(entry);
  return plan;
}

const isEmpty = (plan: WatchNextPlan) => !plan.insert.length && !plan.update.length && !plan.remove.length;

let syncing: Promise<void> = Promise.resolve();

/** Brings the system row in line with `entries`, one sync after the other. */
export function syncWatchNext(entries: WatchNextEntry[]): Promise<void> {
  syncing = syncing
    .then(async () => {
      const plan = watchNextPlan(entries, await TvMedia.watchNextRows());
      if (!isEmpty(plan)) await TvMedia.applyWatchNext(JSON.stringify(plan));
    })
    .catch((error: unknown) => appLog.warn('watch-next', `sync failed: ${error instanceof Error ? error.message : String(error)}`));
  return syncing;
}

const hiddenUpNext = (profileId: string) => stores.profilePrefs.getState().prefs[profileId]?.upNextHidden ?? [];

/** What the system row should show now, or null while it is not known yet (starting, profile loading). */
async function currentEntries(): Promise<WatchNextEntry[] | null> {
  const { status, activeProfileId } = stores.session.getState();
  if (status === 'anonymous') return [];
  if (status !== 'authenticated') return null;
  // The profile picker: the last profile's titles leave the home screen (the row is not per profile).
  if (!activeProfileId) return [];
  const progress = stores.progress.getState();
  if (progress.profileId !== activeProfileId || progress.items.status !== 'success') return null;
  return watchNextEntries(progress.items.data ?? [], activeProfileId, hiddenUpNext(activeProfileId), (seriesId) =>
    api.catalog.savedSeriesDetails(seriesId).catch(() => null),
  );
}

/** Android TV and Google TV: the active profile's Continue Watching in the home screen's "Continue watching" row (issue #165). */
export function useWatchNextSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = '';
    let latest = 0;
    const sync = () => {
      timer = undefined;
      const run = latest;
      void currentEntries().then((entries) => {
        if (!entries || run !== latest) return;
        const key = JSON.stringify(entries);
        if (key === last) return;
        last = key;
        void syncWatchNext(entries);
      });
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      // A change also makes entries still being read out of date.
      latest += 1;
      // JavaScript timers wait while the app is in the background, so there the row is written at once (issue #423).
      if (AppState.currentState === 'background') sync();
      else timer = setTimeout(sync, WATCH_NEXT_DELAY_MS);
    };
    // Home pressed: what was still waiting is written now.
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'background' || !timer) return;
      clearTimeout(timer);
      sync();
    });
    schedule();
    const unsubscribe = [stores.session.subscribe(schedule), stores.progress.subscribe(schedule), stores.profilePrefs.subscribe(schedule)];
    return () => {
      if (timer) clearTimeout(timer);
      latest += 1;
      appState.remove();
      unsubscribe.forEach((stop) => stop());
    };
  }, [enabled]);
}

/** A title chosen in the home screen's row, waiting for its profile and progress to be ready. */
export const watchNextOpen = createStore<{ pending: string | null }>()(() => ({ pending: null }));

/** Takes the title the app was opened with from the home screen row, and the ones chosen while it runs. */
export function useWatchNextLaunch(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const opened = TvMedia.takeWatchNextOpen();
    if (opened) watchNextOpen.setState({ pending: opened });
    const subscription = TvMedia.addListener('onWatchNextOpen', ({ id }) => watchNextOpen.setState({ pending: id }));
    return () => subscription.remove();
  }, [enabled]);
}

/**
 * Plays the episode after the finished `entry` from the start over the series' details, like Home's "Next" card (D-258).
 * Does nothing once the card is gone from Home, or if the person moved on while the episode list was read.
 */
async function playNextEpisode(entry: ProgressDto, profileId: string) {
  const items = stores.progress.getState().items.data ?? [];
  const offered = continueSlots(items, hiddenUpNext(profileId), Number.POSITIVE_INFINITY).some(
    (slot) => slot.upNext && slot.progress.itemId === entry.itemId,
  );
  const stack = navStore.getState().stack;
  const series = offered ? await api.catalog.seriesDetails(entry.seriesId!).catch(() => null) : null;
  const episode = series ? nextEpisodeResolver(items)(entry, series) : null;
  if (navStore.getState().stack !== stack || stores.session.getState().activeProfileId !== profileId) return;
  if (!episode) {
    appLog.info('watch-next', 'the next episode chosen on the home screen is no longer offered');
    return;
  }
  appLog.info('watch-next', `opened next episode ${episode.id} from the home screen`);
  const details = progressDetails(entry);
  if (details) navStore.getState().push({ name: 'details', ...details });
  const show = { title: entry.title, masterId: entry.masterId, seriesId: entry.seriesId!, posterUrl: entry.posterUrl };
  navStore.getState().push({ name: 'player', target: episodeTarget(show, episode) });
}

/**
 * Plays the chosen title once its profile is on and its progress loaded, like "Continue Watching" on Home (over its
 * details page). Another profile, or a title no longer in Continue Watching, only opens Home (D-147).
 */
export function openPendingWatchNext(): boolean {
  const { pending } = watchNextOpen.getState();
  if (!pending) return false;
  const { activeProfileId } = stores.session.getState();
  if (!activeProfileId) return false;
  const target = parseWatchNextId(pending);
  if (target?.profileId === activeProfileId) {
    const progress = stores.progress.getState();
    if (progress.profileId !== activeProfileId || progress.items.status === 'loading' || progress.items.status === 'idle') return false;
    const entry = progress.items.data?.find((p) => p.kind === target.kind && p.itemId === target.itemId);
    watchNextOpen.setState({ pending: null });
    navStore.getState().goSection('home');
    if (target.nextEpisodeId) {
      if (entry?.seriesId) void playNextEpisode(entry, activeProfileId);
    } else if (entry && entry.positionSeconds >= MIN_RESUME_SECONDS && !isCompleted(entry.positionSeconds, entry.durationSeconds)) {
      appLog.info('watch-next', `opened ${entry.kind} ${entry.itemId} from the home screen`);
      playFromContinue(navStore, entry);
    } else appLog.info('watch-next', 'the title chosen on the home screen is no longer in Continue Watching');
    return true;
  }
  watchNextOpen.setState({ pending: null });
  navStore.getState().goSection('home');
  return true;
}

/** Signed in with a profile: plays what was chosen on the home screen as soon as it can. */
export function useOpenWatchNext() {
  useEffect(() => {
    openPendingWatchNext();
    const run = () => void openPendingWatchNext();
    const unsubscribe = [watchNextOpen.subscribe(run), stores.progress.subscribe(run), stores.session.subscribe(run)];
    return () => unsubscribe.forEach((stop) => stop());
  }, []);
}

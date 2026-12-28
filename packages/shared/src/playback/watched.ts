import type { ApiClient } from '../api/apiClient';
import type { Episode, MasterDetails, ProgressDto, ProgressKind, ProgressRequest } from '../api/types';
import type { ProfilePrefsState, ProfilePrefsStore } from '../stores/profilePrefsStore';
import {
  episodeProgressEntries,
  episodeStreamIds,
  findEpisodeProgress,
  listSeriesVersion,
  masterProgress,
  openSeriesVersion,
} from './seriesVersions';
import type { MergedEpisode, MergedSeries } from './seriesVersions';
import type { LibraryStore } from '../stores/libraryStore';
import { selectVariant } from '../stores/libraryStore';
import type { ProgressState, ProgressStore } from '../stores/progressStore';
import { continueTitleKey, continueWatchingEntries, continueWatchingSlots, isCompleted, orderedEpisodes, upNextEpisode } from './rules';
import type { ContinueSlot } from './rules';
import { t } from '../i18n/i18n';
import type { IconName } from '../design/icons';

/**
 * Watched titles (D-081): the "Watched" tag on covers and in details, and the card menu's "Mark as watched". One set of
 * rules for every app; the screens only draw it. A title is watched when its saved progress is finished (D-042 rules:
 * 95 % played or under 2 minutes left); marking it watched saves finished progress.
 */

export const isWatched = (progress: Pick<ProgressDto, 'positionSeconds' | 'durationSeconds'> | null | undefined) =>
  !!progress && isCompleted(progress.positionSeconds, progress.durationSeconds);

/** Continue Watching places without the next-episode cards the profile removed (`hidden`, DECISIONS.md#d-245). */
export const continueSlots = (items: ProgressDto[], hidden: string[], limit = 20): ContinueSlot[] =>
  continueWatchingSlots(items, limit).filter((slot) => !slot.upNext || !hidden.includes(slot.progress.itemId));

/**
 * The episode an `upNext` place offers: the first one after the finished episode that is not watched, in this or another
 * version of the series (D-246). Null after the last one. Home and the TV home screen's row share it (D-258).
 */
export function nextEpisodeResolver(items: ProgressDto[]) {
  const finishedEpisodes = items.filter((p) => p.kind === 'episode' && isWatched(p));
  const finished = new Set(finishedEpisodes.map((p) => p.itemId));
  const finishedNumbers = new Set(finishedEpisodes.map((p) => `${continueTitleKey(p)}|${p.seasonNumber}|${p.episodeNumber}`));
  return <E extends Episode>(progress: ProgressDto, series: { seasons: { number: number; episodes: E[] }[] }): E | null => {
    const key = continueTitleKey(progress);
    return upNextEpisode(
      series,
      progress.itemId,
      (episode) =>
        finished.has(episode.id) ||
        (episode.episodeNumber != null && finishedNumbers.has(`${key}|${episode.seasonNumber}|${episode.episodeNumber}`)),
    );
  };
}

/** Progress entries of a movie title (any of its versions). */
export const movieEntries = (items: ProgressDto[], masterId: string) =>
  items.filter((item) => item.kind === 'movie' && item.masterId === masterId);

/** A movie title is watched when any of its versions was finished. */
export const isMovieWatched = (items: ProgressDto[], masterId: string) => movieEntries(items, masterId).some(isWatched);

/** Finished progress for a title that may never have played: without a known runtime, 1 of 1 second counts as done. */
export function watchedRequest(
  entry: Omit<ProgressRequest, 'positionSeconds' | 'durationSeconds'> & { durationSeconds?: number | null },
): ProgressRequest {
  const duration = entry.durationSeconds && entry.durationSeconds > 0 ? entry.durationSeconds : 1;
  return { ...entry, positionSeconds: duration, durationSeconds: duration };
}

/** Marks a movie title watched (its chosen or first version) or not watched (all its versions' progress removed). */
export async function setMovieWatched(
  stores: { library: LibraryStore; progress: ProgressStore },
  masterId: string,
  watched: boolean,
): Promise<void> {
  const progress = stores.progress.getState();
  if (!watched) {
    for (const entry of movieEntries(progress.items.data ?? [], masterId)) await progress.remove('movie', entry.itemId);
    return;
  }
  const details: MasterDetails | null = await stores.library.getState().loadDetails('movies', masterId);
  if (!details) return;
  const variant = selectVariant(stores.library.getState(), details);
  if (!variant) return;
  const existing = movieEntries(progress.items.data ?? [], masterId).find((entry) => entry.itemId === variant.streamId);
  await progress.save(
    'movie',
    variant.streamId,
    watchedRequest({
      title: details.title,
      masterId,
      posterUrl: details.posterUrl,
      containerExtension: variant.containerExtension,
      durationSeconds: existing?.durationSeconds,
    }),
  );
}

/** Marks one Continue Watching entry (a movie or an episode) as finished. */
export function markEntryWatched(progress: ProgressStore, entry: ProgressDto): Promise<void> {
  return progress.getState().save(
    entry.kind as ProgressKind,
    entry.itemId,
    watchedRequest({
      title: entry.title,
      masterId: entry.masterId,
      seriesId: entry.seriesId,
      seasonNumber: entry.seasonNumber,
      episodeNumber: entry.episodeNumber,
      posterUrl: entry.posterUrl,
      containerExtension: entry.containerExtension,
      durationSeconds: entry.durationSeconds,
    }),
  );
}

/**
 * A Continue Watching card (DECISIONS.md#d-245): a title in progress, or the next episode of a series whose newest
 * episode was finished (`progress` is that finished episode).
 */
export type ContinueCard = { kind: 'resume'; progress: ProgressDto } | { kind: 'next'; progress: ProgressDto; episode: Episode };

/** How many removed next-episode cards a profile remembers; the oldest are forgotten first. */
export const MAX_HIDDEN_UP_NEXT = 50;

/** The finished episode behind this next-episode card was taken off Continue Watching (D-245). */
export const isUpNextHidden = (prefs: ProfilePrefsState['prefs'], profileId: string | null, finishedItemId: string) =>
  !!profileId && (prefs[profileId]?.upNextHidden ?? []).includes(finishedItemId);

/**
 * Takes a next-episode card off Continue Watching: the finished episode stays watched, so its id is noted per profile
 * (synced with the other settings, D-225). Watching any episode of the series afterwards brings the series back.
 */
export async function hideUpNext(prefs: ProfilePrefsStore, profileId: string | null, finishedItemId: string): Promise<void> {
  if (!profileId) return;
  const current = prefs.getState().prefs[profileId]?.upNextHidden ?? [];
  if (current.includes(finishedItemId)) return;
  await prefs.getState().update(profileId, { upNextHidden: [finishedItemId, ...current].slice(0, MAX_HIDDEN_UP_NEXT) });
}

/** Removes a Continue Watching entry: for a series, all its unfinished episodes (D-078). */
export async function removeFromContinueWatching(progress: ProgressStore, entry: ProgressDto): Promise<void> {
  for (const item of continueWatchingEntries(progress.getState().items.data ?? [], entry))
    await progress.getState().remove(item.kind as ProgressKind, item.itemId);
}

/** What a card's menu offers (D-078, D-081). The apps turn each id into an action and a button or menu item. */
export type CardMenuItemId = 'details' | 'watched' | 'unwatched' | 'mylist-add' | 'mylist-remove' | 'remove';
export interface CardMenuItem {
  id: CardMenuItemId;
  label: string;
  /** Shown after the text, the same on every app (D-182). */
  icon: IconName;
}

export function cardMenuItems(
  card:
    | { kind: 'continue'; entry: ProgressDto; onList?: boolean }
    | { kind: 'next'; entry: ProgressDto; onList?: boolean }
    | { kind: 'movie'; watched: boolean; onList?: boolean }
    | { kind: 'series'; watched: boolean; onList?: boolean },
): CardMenuItem[] {
  const details: CardMenuItem = { id: 'details', label: t('Go to details'), icon: 'info' };
  // Add to / Remove from My List (D-078): on every card that stands for a title.
  const myList: CardMenuItem = card.onList
    ? { id: 'mylist-remove', label: t('Remove from My List'), icon: 'bookmarkOutline' }
    : { id: 'mylist-add', label: t('Add to My List'), icon: 'bookmark' };
  switch (card.kind) {
    case 'continue':
      return [
        // An episode started without its series title (from search or the guide) has no details page to go to.
        ...(card.entry.masterId ? [details] : []),
        { id: 'watched', label: card.entry.kind === 'episode' ? t('Mark episode as watched') : t('Mark as watched'), icon: 'eye' },
        ...(card.entry.masterId ? [myList] : []),
        { id: 'remove', label: t('Remove from Continue Watching'), icon: 'trash' },
      ];
    case 'next':
      // The episode after a finished one (D-245): "Mark episode as watched" marks that next episode.
      return [
        ...(card.entry.masterId ? [details] : []),
        { id: 'watched', label: t('Mark episode as watched'), icon: 'eye' },
        ...(card.entry.masterId ? [myList] : []),
        { id: 'remove', label: t('Remove from Continue Watching'), icon: 'trash' },
      ];
    case 'movie':
      return [
        details,
        card.watched
          ? { id: 'unwatched', label: t('Mark as not watched'), icon: 'eyeOff' }
          : { id: 'watched', label: t('Mark as watched'), icon: 'eye' },
        myList,
      ];
    case 'series':
      return [
        details,
        card.watched
          ? { id: 'unwatched', label: t('Mark series as not watched'), icon: 'eyeOff' }
          : { id: 'watched', label: t('Mark series as watched'), icon: 'eye' },
        myList,
      ];
  }
}

/** The My List entry behind a Continue Watching card (D-078): its title's section and card; null without a title. */
export function continueWatchlistEntry(
  entry: ProgressDto,
): { section: 'movies' | 'series'; card: { id: string; title: string; year: null; posterUrl: string | null } } | null {
  if (!entry.masterId) return null;
  return {
    section: entry.kind === 'episode' ? 'series' : 'movies',
    card: { id: entry.masterId, title: entry.title, year: null, posterUrl: entry.posterUrl },
  };
}

/** Where an episode's download is, for its menu item. */
export interface DownloadMenuState {
  status: 'none' | 'downloading' | 'paused' | 'completed' | 'failed';
  /** 0 to 100. */
  percent?: number;
}

export type EpisodeMenuItemId = 'watched' | 'unwatched' | 'download' | 'play-on-tv' | 'external';
export interface EpisodeMenuItem {
  id: EpisodeMenuItemId;
  label: string;
  /** The icon the row's button had, shown after the text (D-078). */
  icon: IconName;
  /** Shown but not selectable (an episode already downloaded). */
  disabled?: boolean;
}

/**
 * An episode's options (D-078): the "…" button next to Play in series details, and holding OK / a long touch /
 * right-click on the episode. Only Play and the version choice stay in the row, so it fits a phone. Items for things
 * the device or profile cannot do are left out: pass `download` only where downloads work, `tvName` only on a phone
 * with a paired TV, `externalPlayer` only where another player can be opened (not Kids profiles).
 */
export function episodeMenuItems(episode: {
  watched: boolean;
  download?: DownloadMenuState | null;
  tvName?: string | null;
  externalPlayer?: 'app' | 'vlc' | null;
}): EpisodeMenuItem[] {
  const items: EpisodeMenuItem[] = [
    episode.watched
      ? { id: 'unwatched', label: t('Mark as not watched'), icon: 'eyeOff' }
      : { id: 'watched', label: t('Mark as watched'), icon: 'eye' },
  ];
  const download = episode.download;
  if (download) {
    const percent = Math.round(download.percent ?? 0);
    const label = {
      none: () => t('Download'),
      downloading: () => t('Pause download ({percent} %)', { percent }),
      paused: () => t('Resume download ({percent} %)', { percent }),
      failed: () => t('Download failed · Retry'),
      completed: () => t('Downloaded'),
    }[download.status]();
    const icon = ({ none: 'download', downloading: 'pause', paused: 'download', failed: 'alert', completed: 'check' } as const)[
      download.status
    ];
    items.push({ id: 'download', label, icon, ...(download.status === 'completed' ? { disabled: true } : {}) });
  }
  if (episode.tvName) items.push({ id: 'play-on-tv', label: t('Play on {tv}', { tv: episode.tvName }), icon: 'tv' });
  if (episode.externalPlayer)
    items.push({
      id: 'external',
      label: episode.externalPlayer === 'vlc' ? t('Open in VLC') : t('Open in another player'),
      icon: 'external',
    });
  return items;
}

/** The tag's text (bottom right of a cover, next to the title in details). */
export const watchedLabel = () => t('Watched');

// Episodes and whole series (D-081).

/** An episode is watched when its newest progress, in any version, is finished. */
export const isEpisodeWatched = (progress: Pick<ProgressState, 'items'>, episode: Episode | MergedEpisode) =>
  isWatched(findEpisodeProgress(progress, episode));

/** Every episode of every season is watched (and there is at least one). */
export function allEpisodesWatched(progress: Pick<ProgressState, 'items'>, series: Pick<MergedSeries, 'seasons'>): boolean {
  const episodes = series.seasons.flatMap((season) => season.episodes);
  return episodes.length > 0 && episodes.every((episode) => isEpisodeWatched(progress, episode));
}

/**
 * What a series' Play button starts (issue #133, D-131): the episode in progress; once that one is finished, the next
 * episode not watched yet (a newly released one, say); otherwise the last one watched, as before; without any progress,
 * the first episode.
 */
export type SeriesStart =
  { kind: 'resume'; progress: ProgressDto } | { kind: 'next'; episode: MergedEpisode } | { kind: 'first'; episode: MergedEpisode };

export function seriesStart(
  progress: Pick<ProgressState, 'items'>,
  series: Pick<MergedSeries, 'seasons'> | null,
  resume: ProgressDto | null,
): SeriesStart | null {
  const episodes = series ? orderedEpisodes(series) : [];
  const unwatched = (episode: MergedEpisode) => !isEpisodeWatched(progress, episode);
  if (resume) {
    let at = episodes.findIndex((episode) => episodeStreamIds(episode).includes(resume.itemId));
    // Progress made in another version of the series: the same episode here, by number (D-272).
    const elsewhere = at < 0 && !!resume.seriesId && !!episodes[0] && resume.seriesId !== episodes[0].seriesId;
    if (elsewhere)
      at = episodes.findIndex((episode) => episode.seasonNumber === resume.seasonNumber && episode.episodeNumber === resume.episodeNumber);
    const here = episodes[at];
    // This version does not have it: its first episode still to watch.
    if (elsewhere && !here) return { kind: 'next', episode: episodes.find(unwatched) ?? episodes[0]! };
    if (!isWatched(resume))
      return {
        kind: 'resume',
        progress:
          elsewhere && here ? { ...resume, itemId: here.id, seriesId: here.seriesId, containerExtension: here.containerExtension } : resume,
      };
    const next = at < 0 ? undefined : episodes.slice(at + 1).find(unwatched);
    return next ? { kind: 'next', episode: next } : { kind: 'resume', progress: resume };
  }
  return episodes[0] ? { kind: 'first', episode: episodes[0] } : null;
}

/** The Play button's text for `seriesStart`: "Resume S1:E4", "Play S1:E5" or "Play". */
export function seriesStartLabel(start: SeriesStart | null): string {
  if (start?.kind === 'resume')
    return t('Resume S{seasonNumber}:E{episodeNumber}', {
      seasonNumber: start.progress.seasonNumber ?? '',
      episodeNumber: start.progress.episodeNumber ?? '',
    });
  if (start?.kind === 'next')
    return t('Play S{seasonNumber}:E{episodeNumber}', {
      seasonNumber: start.episode.seasonNumber,
      episodeNumber: start.episode.episodeNumber ?? '',
    });
  return t('Play');
}

/** What an episode's progress belongs to: the series title (for Continue Watching and the cover tag). */
export interface EpisodeContext {
  title: string;
  masterId?: string | null;
  posterUrl?: string | null;
}

/** Marks one episode watched (finished progress on this version) or not watched (every version's progress removed). */
export async function setEpisodeWatched(
  progress: ProgressStore,
  episode: Episode & { seriesId: string; masterId?: string | null; versions?: MergedEpisode['versions'] },
  context: EpisodeContext,
  watched: boolean,
): Promise<void> {
  const state = progress.getState();
  if (!watched) {
    const ids = [...new Set([episode.id, ...episodeStreamIds(episode as MergedEpisode)])];
    const key = { ...episode, masterId: episode.masterId ?? context.masterId };
    for (const id of new Set(episodeProgressEntries(state, ids, key).map((item) => item.itemId))) await state.remove('episode', id);
    return;
  }
  const existing = findEpisodeProgress(state, episode);
  await state.save(
    'episode',
    episode.id,
    watchedRequest({
      title: context.title,
      masterId: context.masterId ?? null,
      posterUrl: context.posterUrl ?? null,
      seriesId: episode.seriesId,
      seasonNumber: episode.seasonNumber,
      episodeNumber: episode.episodeNumber,
      containerExtension: episode.containerExtension,
      durationSeconds: existing?.durationSeconds || episode.durationSeconds,
    }),
  );
}

/**
 * The "fully watched" note behind the tag on a series cover. A card does not know how many episodes a series has, so
 * the note is kept per profile on this device: set when the series is marked watched or its details show every
 * episode finished; cleared when marked not watched or an episode is unwatched.
 */
export const isSeriesWatched = (prefs: ProfilePrefsState['prefs'], profileId: string | null, masterId: string) =>
  !!profileId && (prefs[profileId]?.watchedSeries ?? []).includes(masterId);

export async function noteSeriesWatched(prefs: ProfilePrefsStore, profileId: string | null, masterId: string, watched: boolean) {
  if (!profileId) return;
  const current = prefs.getState().prefs[profileId]?.watchedSeries ?? [];
  if (current.includes(masterId) === watched) return;
  await prefs.getState().update(profileId, {
    watchedSeries: watched ? [...current, masterId] : current.filter((id) => id !== masterId),
  });
}

/** Every episode of the season is watched (and there is at least one). */
export const isSeasonWatched = (progress: Pick<ProgressState, 'items'>, season: { episodes: MergedEpisode[] }) =>
  season.episodes.length > 0 && season.episodes.every((episode) => isEpisodeWatched(progress, episode));

/**
 * Marks every episode of one season watched or not watched (issue #132, D-081): only the seasons seen so far, while a
 * later one is still to watch. The series' cover tag follows once its details show every episode watched (D-081).
 */
export async function setSeasonWatched(
  progress: ProgressStore,
  season: { episodes: MergedEpisode[] },
  context: EpisodeContext,
  watched: boolean,
): Promise<void> {
  const pending = season.episodes.filter((episode) => isEpisodeWatched(progress.getState(), episode) !== watched);
  for (let start = 0; start < pending.length; start += 5)
    await Promise.all(pending.slice(start, start + 5).map((episode) => setEpisodeWatched(progress, episode, context, watched)));
}

/** Marks every episode of the series' open version (D-272) watched or not watched, and updates the note. */
export async function setSeriesWatched(
  deps: { api: Pick<ApiClient, 'catalog'>; library: LibraryStore; progress: ProgressStore; profilePrefs: ProfilePrefsStore },
  masterId: string,
  watched: boolean,
): Promise<void> {
  const details = await deps.library.getState().loadDetails('series', masterId);
  if (!details) return;
  const resume = masterProgress(deps.progress.getState().items.data ?? [], details, 'episode');
  const variant = openSeriesVersion(deps.library.getState(), details, resume);
  if (!variant) return;
  const version = { seriesId: variant.streamId, label: variant.label };
  const series = listSeriesVersion({ ...version, details: await deps.api.catalog.seriesDetails(version.seriesId) }, masterId);
  const context = { title: details.title, masterId, posterUrl: details.posterUrl };
  const pending = series.seasons
    .flatMap((season) => season.episodes)
    .filter((episode) => isEpisodeWatched(deps.progress.getState(), episode) !== watched);
  // A few at a time: a long series is hundreds of requests.
  for (let start = 0; start < pending.length; start += 5)
    await Promise.all(pending.slice(start, start + 5).map((episode) => setEpisodeWatched(deps.progress, episode, context, watched)));
  await noteSeriesWatched(deps.profilePrefs, deps.progress.getState().profileId, masterId, watched);
}

export type TitleActionId = 'trailer' | 'mylist' | 'regroup' | EpisodeMenuItemId;

export interface TitleActionItem {
  id: TitleActionId;
  label: string;
  icon: IconName;
  disabled?: boolean;
}

/**
 * The details' "…" menu, where the round buttons do not fit beside Play (DECISIONS.md#d-279): only what applies to this
 * title, app and profile. `trailer`: its button did not fit either, so it is the first line.
 */
export function titleMenuItems(title: {
  trailer: boolean;
  myList: { saved: boolean; label: string };
  watched: { watched: boolean; label: string };
  download?: DownloadMenuState | null;
  tvName?: string | null;
  externalPlayer?: 'app' | 'vlc' | null;
  regroup: boolean;
}): TitleActionItem[] {
  const [watched, ...rest] = episodeMenuItems({
    watched: title.watched.watched,
    download: title.download,
    tvName: title.tvName,
    externalPlayer: title.externalPlayer,
  });
  return [
    ...(title.trailer ? [{ id: 'trailer' as const, label: t('Trailer'), icon: 'film' as const }] : []),
    { id: 'mylist', label: title.myList.label, icon: title.myList.saved ? 'bookmark' : 'bookmarkOutline' },
    { ...watched!, label: title.watched.label },
    ...rest,
    ...(title.regroup ? [{ id: 'regroup' as const, label: t('Split or merge'), icon: 'merge' as const }] : []),
  ];
}

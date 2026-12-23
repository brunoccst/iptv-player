import type { ApiClient } from '../api/apiClient';
import type { Episode, MasterDetails, ProgressDto, Season, SeriesDetails, VariantInfo } from '../api/types';
import { selectVariant } from '../stores/libraryStore';
import { findProgress, type ProgressState } from '../stores/progressStore';
import type { PlayTarget } from './targets';

/**
 * One version, one season (DECISIONS.md#d-271). A series title can have several versions ("EN - Show", "GE - Show 4K");
 * each is its own series at the provider with its own seasons and episodes. Details and the player load only the open
 * one; progress made in another version counts by title, season and episode number.
 */

/** One version of a series, in the title's version order (best first). */
export interface SeriesVersion {
  seriesId: string;
  /** Version label shown next to episodes ("ENG 4K"). */
  label: string;
  details: SeriesDetails;
}

/** One copy of an episode in the listed version. */
export interface EpisodeVersion {
  seriesId: string;
  label: string;
  episode: Episode;
}

/**
 * An episode of the list. Its own fields (id, container, …) are those of the copy it plays by default, so it can be
 * passed wherever an `Episode` is expected; `versions` lists every copy the version has of it, the default first.
 */
export interface MergedEpisode extends Episode {
  seriesId: string;
  /** The library title, to find progress made in another version. */
  masterId?: string | null;
  versions: EpisodeVersion[];
}

export interface MergedSeason extends Season {
  episodes: MergedEpisode[];
}

export interface MergedSeries extends SeriesDetails {
  seasons: MergedSeason[];
}

/** Versions loaded at once; the rest wait, so a title with ten versions does not send ten requests together. */
const PARALLEL_REQUESTS = 3;

/**
 * Loads the episode lists of these versions (best first). A version that fails to load is left out; only when all
 * fail does this fail, with the first version's error. `parallel` is how many are asked for at once.
 */
export async function loadSeriesVersions(
  api: Pick<ApiClient, 'catalog'>,
  versions: { seriesId: string; label: string }[],
  signal?: AbortSignal,
  parallel = PARALLEL_REQUESTS,
): Promise<SeriesVersion[]> {
  const results: (SeriesVersion | { error: unknown })[] = new Array(versions.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < versions.length) {
      const index = nextIndex++;
      const version = versions[index]!;
      try {
        results[index] = { ...version, details: await api.catalog.seriesDetails(version.seriesId, signal) };
      } catch (error) {
        results[index] = { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, versions.length) }, worker));
  const loaded = results.filter((result): result is SeriesVersion => 'details' in result);
  if (loaded.length === 0 && results.length > 0) throw (results[0] as { error: unknown }).error;
  return loaded;
}

/**
 * The episode list of one version. Episodes without a number stay separate; a number listed twice becomes one episode
 * with two copies, when they are the same episode.
 */
export function listSeriesVersion(version: SeriesVersion, masterId?: string | null): MergedSeries {
  return {
    ...version.details,
    seasons: [...version.details.seasons]
      .sort((a, b) => a.number - b.number)
      .map((season) => {
        const episodes = new Map<string, EpisodeVersion[]>();
        for (const episode of season.episodes) {
          let key = episode.episodeNumber == null ? `id:${episode.id}` : `e:${episode.episodeNumber}`;
          let label = version.label;
          const listed = episodes.get(key);
          if (listed) {
            // The same number twice (a provider mistake). Another copy of the same episode becomes one more choice in
            // its picker; two different episodes stay separate.
            if (listed.some((copy) => sameEpisode(copy.episode, episode))) label = `${version.label} #${listed.length + 1}`;
            else key = `id:${episode.id}`;
          }
          const list = episodes.get(key) ?? [];
          list.push({ seriesId: version.seriesId, label, episode });
          episodes.set(key, list);
        }
        return {
          ...season,
          coverUrl: season.coverUrl ?? null,
          episodes: [...episodes.values()].map((copies) => mergeEpisode(copies, masterId)).sort(byNumber),
        };
      }),
  };
}

/** "S01E03" or "S1 E3" in an episode title. */
const EPISODE_MARK = /\bS(\d{1,3})\s*E(\d{1,4})\b/i;

/**
 * Whether two entries with the same number in one version are copies of one episode: the same title, or titles that
 * name the same season and episode ("Show - S01E03 - 9:00 A.M.").
 */
function sameEpisode(a: Episode, b: Episode): boolean {
  const title = (episode: Episode) => episode.title.trim().toLowerCase();
  if (title(a) && title(a) === title(b)) return true;
  const markA = EPISODE_MARK.exec(a.title);
  const markB = EPISODE_MARK.exec(b.title);
  return !!markA && !!markB && Number(markA[1]) === Number(markB[1]) && Number(markA[2]) === Number(markB[2]);
}

function mergeEpisode(versions: EpisodeVersion[], masterId?: string | null): MergedEpisode {
  const [first] = versions as [EpisodeVersion];
  const pick = <K extends 'plot' | 'stillUrl' | 'durationSeconds'>(key: K) =>
    first.episode[key] ?? versions.find((v) => v.episode[key] != null)?.episode[key] ?? null;
  return {
    ...first.episode,
    plot: pick('plot'),
    stillUrl: pick('stillUrl'),
    durationSeconds: pick('durationSeconds'),
    seriesId: first.seriesId,
    masterId,
    versions,
  };
}

// Same order as `orderedEpisodes`.
const byNumber = (a: MergedEpisode, b: MergedEpisode) => (a.episodeNumber ?? 0) - (b.episodeNumber ?? 0);

/**
 * The episode as it plays in one of its versions (the per-episode version choice), by that version's episode id: one
 * version can have two copies of an episode.
 */
export function episodeInVersion(episode: MergedEpisode, episodeId: string | null | undefined): MergedEpisode {
  const version = episode.versions.find((v) => v.episode.id === episodeId);
  if (!version || version === episode.versions[0]) return episode;
  return { ...version.episode, seriesId: version.seriesId, masterId: episode.masterId, versions: episode.versions };
}

/** Stream ids of every copy of this episode, e.g. to find saved progress for any of them. */
export const episodeStreamIds = (episode: Episode | MergedEpisode): string[] =>
  'versions' in episode ? episode.versions.map((v) => v.episode.id) : [episode.id];

/** What tells two versions' entries are one episode. */
export interface EpisodeKey {
  masterId?: string | null;
  seriesId?: string | null;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
}

const numberKey = (e: EpisodeKey) =>
  e.masterId && e.seasonNumber != null && e.episodeNumber != null ? `${e.masterId}|${e.seasonNumber}|${e.episodeNumber}` : null;

/** Episode progress by id and by title and number, built once per progress list: a long season asks thousands of times. */
const indexes = new WeakMap<ProgressDto[], { byId: Map<string, ProgressDto>; byNumber: Map<string, ProgressDto[]> }>();

function indexOf(items: ProgressDto[]) {
  let index = indexes.get(items);
  if (index) return index;
  index = { byId: new Map(), byNumber: new Map() };
  for (const item of items) {
    if (item.kind !== 'episode') continue;
    if (!index.byId.has(item.itemId)) index.byId.set(item.itemId, item);
    const key = numberKey(item);
    if (!key) continue;
    const list = index.byNumber.get(key);
    if (list) list.push(item);
    else index.byNumber.set(key, [item]);
  }
  indexes.set(items, index);
  return index;
}

/**
 * Every saved progress entry of this episode: by its ids, and by title, season and episode number from the other
 * versions of the series. In one version only ids count: two episodes there can carry one number.
 */
export function episodeProgressEntries(state: Pick<ProgressState, 'items'>, ids: string[], episode: EpisodeKey): ProgressDto[] {
  const items = state.items.data;
  if (!items) return [];
  const { byId, byNumber } = indexOf(items);
  const found = ids.flatMap((id) => byId.get(id) ?? []);
  const key = numberKey(episode);
  if (key && episode.seriesId)
    for (const item of byNumber.get(key) ?? []) if (item.seriesId && item.seriesId !== episode.seriesId) found.push(item);
  return found;
}

const newest = (entries: ProgressDto[]) =>
  entries.reduce<ProgressDto | null>((best, entry) => (!best || entry.updatedAt > best.updatedAt ? entry : best), null);

/** The newest saved progress of this episode, in any version of the series. */
export function findEpisodeProgress(state: Pick<ProgressState, 'items'>, episode: Episode | MergedEpisode): ProgressDto | null {
  return newest(episodeProgressEntries(state, episodeStreamIds(episode), episode as MergedEpisode));
}

/** The saved progress a player resumes `target` from: its own, or the same episode's in another version. */
export function findTargetProgress(
  state: Pick<ProgressState, 'items'>,
  target: Pick<PlayTarget, 'kind' | 'streamId' | 'masterId' | 'seriesId' | 'seasonNumber' | 'episodeNumber'>,
): ProgressDto | null {
  if (target.kind === 'live') return null;
  if (target.kind === 'movie') return findProgress(state, 'movie', target.streamId);
  return newest(episodeProgressEntries(state, [target.streamId], target));
}

/**
 * The version a series opens on: the one picked for it since the app started, else the one of its newest progress
 * (`resume`), else the one a title starts with (D-087).
 */
export function openSeriesVersion(
  state: Parameters<typeof selectVariant>[0],
  master: MasterDetails,
  resume: Pick<ProgressDto, 'seriesId'> | null,
): VariantInfo | null {
  const picked = master.variants.some((v) => v.streamId === state.selectedVariants[master.id]);
  const watching = picked ? undefined : master.variants.find((v) => v.streamId === resume?.seriesId);
  return watching ?? selectVariant(state, master);
}

/** A title's newest progress of this kind, in any version. */
export const masterProgress = (items: ProgressDto[], master: MasterDetails, kind: 'movie' | 'episode'): ProgressDto | null =>
  items.find(
    (p) =>
      p.kind === kind &&
      (p.masterId === master.id || master.variants.some((v) => v.streamId === (kind === 'movie' ? p.itemId : p.seriesId))),
  ) ?? null;

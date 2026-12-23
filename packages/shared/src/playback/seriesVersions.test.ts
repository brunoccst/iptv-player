import { describe, expect, it } from 'vitest';
import type { Episode, SeriesDetails } from '../api/types';
import { nextEpisode, orderedEpisodes } from './rules';
import {
  episodeInVersion,
  findEpisodeProgress,
  loadSeriesVersions,
  findTargetProgress,
  listSeriesVersion,
  openSeriesVersion,
  type MergedEpisode,
  type SeriesVersion,
} from './seriesVersions';

const episode = (id: string, seasonNumber: number, episodeNumber: number | null, extra: Partial<Episode> = {}): Episode => ({
  id,
  seasonNumber,
  episodeNumber,
  title: `Episode ${episodeNumber ?? '?'}`,
  plot: null,
  stillUrl: null,
  durationSeconds: null,
  containerExtension: 'mkv',
  ...extra,
});

const details = (id: string, seasons: Record<number, Episode[]>, extra: Partial<SeriesDetails> = {}): SeriesDetails => ({
  summary: {
    id,
    name: `Show ${id}`,
    categoryId: null,
    genre: null,
    lastModifiedAt: null,
    plot: null,
    posterUrl: null,
    rating: null,
    releaseDate: null,
    tmdbId: null,
  },
  backdropUrls: [],
  cast: null,
  director: null,
  trailerYoutubeId: null,
  seasons: Object.entries(seasons).map(([number, episodes]) => ({
    number: Number(number),
    name: `Season ${number}`,
    coverUrl: null,
    episodes,
  })),
  ...extra,
});

const en: SeriesVersion = {
  seriesId: 'en',
  label: 'ENG 4K',
  details: details('en', { 1: [episode('en-3', 1, 3), episode('en-1', 1, 1)], 2: [episode('en-4', 2, 1)] }),
};
const ids = (list: MergedEpisode[]) => list.map((e) => `${e.id}[${e.versions.map((v) => v.label).join(',')}]`);
const saved = (itemId: string, seriesId: string, episodeNumber: number, updatedAt: string) => ({
  kind: 'episode',
  itemId,
  seriesId,
  masterId: 'show',
  seasonNumber: 1,
  episodeNumber,
  positionSeconds: 60,
  updatedAt,
});
const state = (...items: unknown[]) => ({ items: { data: items } }) as never;

describe('one version of a series (D-271)', () => {
  it('lists the version in watch order', () => {
    const list = listSeriesVersion(en, 'show');
    expect(orderedEpisodes(list).map((e) => e.id)).toEqual(['en-1', 'en-3', 'en-4']);
    expect(list.seasons[0]!.episodes[0]).toMatchObject({ seriesId: 'en', masterId: 'show' });
    expect(nextEpisode(list, 'en-3')).toMatchObject({ id: 'en-4' });
  });

  it('keeps episodes without a number, and different episodes with one number, separate', () => {
    const list = listSeriesVersion({
      seriesId: 'x',
      label: 'X',
      details: details('x', {
        0: [episode('special', 0, null)],
        1: [episode('x-1', 1, 1, { title: 'Pilot' }), episode('x-1b', 1, 1, { title: 'The Return' })],
      }),
    });
    expect(list.seasons[0]!.episodes.map((e) => e.id)).toEqual(['special']);
    expect(ids(list.seasons[1]!.episodes)).toEqual(['x-1[X]', 'x-1b[X]']);
  });

  it('another copy of an episode joins its row as one more choice, not another row', () => {
    const list = listSeriesVersion({
      seriesId: 'sub',
      label: 'ENG',
      details: details('sub', {
        1: [episode('a', 1, 3, { title: 'The Pitt - S01E03 - 9:00 A.M.' }), episode('b', 1, 3, { title: 'The Pitt [MULTI-SUB] - S01E03' })],
      }),
    });
    expect(ids(list.seasons[0]!.episodes)).toEqual(['a[ENG,ENG #2]']);
    expect(episodeInVersion(list.seasons[0]!.episodes[0]!, 'b')).toMatchObject({ id: 'b', seriesId: 'sub' });
  });

  it('progress made in another version counts, the newest first; not by number within one version', () => {
    const first = listSeriesVersion(en, 'show').seasons[0]!.episodes[0]!;
    const own = saved('en-1', 'en', 1, '2026-01-01');
    const other = saved('ge-1', 'ge', 1, '2026-02-01');
    expect(findEpisodeProgress(state(own, other), first)).toBe(other);
    expect(findEpisodeProgress(state(saved('en-9', 'en', 1, '2026-03-01')), first)).toBeNull();
    const target = { kind: 'episode' as const, streamId: 'en-1', masterId: 'show', seriesId: 'en', seasonNumber: 1, episodeNumber: 1 };
    expect(findTargetProgress(state(other), target)).toBe(other);
  });

  it('opens the picked version, else the one being watched, else the usual one', () => {
    const variant = (streamId: string) => ({ streamId, label: streamId, audioLanguages: [], subtitleLanguages: [] });
    const master = { id: 'show', variants: [variant('en'), variant('ge'), variant('fr')] } as never;
    const open = (selected: Record<string, string>, seriesId: string | null) =>
      openSeriesVersion({ selectedVariants: selected }, master, { seriesId })?.streamId;
    expect(open({}, null)).toBe('en');
    expect(open({}, 'ge')).toBe('ge');
    expect(open({ show: 'fr' }, 'ge')).toBe('fr');
  });

  it('loads every version, leaves out the ones that fail, and fails only when all do', async () => {
    const requested: string[] = [];
    const api = {
      catalog: {
        seriesDetails: async (id: string) => {
          requested.push(id);
          if (id === 'broken') throw new Error('provider error');
          return en.details;
        },
      },
    } as never;
    const loaded = await loadSeriesVersions(api, [
      { seriesId: 'en', label: 'ENG 4K' },
      { seriesId: 'broken', label: 'B' },
      { seriesId: 'ge', label: 'GER' },
    ]);
    expect(loaded.map((v) => v.seriesId)).toEqual(['en', 'ge']);
    expect(requested).toEqual(['en', 'broken', 'ge']);
    await expect(loadSeriesVersions(api, [{ seriesId: 'broken', label: 'B' }])).rejects.toThrow('provider error');
  });
});

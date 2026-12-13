import type { EpgListing } from '../api/types';
import { intlLocale, t } from '../i18n/i18n';
import { floorToSlot } from './guide';

/**
 * The channel overlay over Live TV loads its channels' guides in blocks of this many channels: an old TV draws a few
 * dozen rows quickly, not a category of hundreds (DECISIONS.md#d-252).
 */
export const OVERLAY_CHUNK = 20;
/** Channels loaded on each side of the playing one when the overlay opens. */
export const OVERLAY_AROUND = 20;

/** First and last block (inclusive) of a range of channels, by block number. */
export interface ChunkRange {
  first: number;
  last: number;
}

/**
 * The blocks holding `around` channels before and after channel `index` of `total` (about 40 channels): the playing
 * channel is always loaded, wherever it is in the list (issue #339).
 */
export function chunksAround(index: number, total: number, around = OVERLAY_AROUND, size = OVERLAY_CHUNK): ChunkRange {
  if (total <= 0) return { first: 0, last: -1 };
  const at = Math.min(Math.max(0, index), total - 1);
  return {
    first: Math.floor(Math.max(0, at - around) / size),
    last: Math.floor(Math.min(total - 1, at + around) / size),
  };
}

/**
 * The range grown by one block on the side the focus is getting close to (`margin` channels from its edge), so the
 * next rows are drawn before the focus reaches them. The same range when nothing needs loading.
 */
export function growChunks(range: ChunkRange, index: number, total: number, margin = 5, size = OVERLAY_CHUNK): ChunkRange {
  const lastChunk = Math.floor((total - 1) / size);
  const start = range.first * size;
  const end = Math.min(total, (range.last + 1) * size);
  const first = index - start < margin && range.first > 0 ? range.first - 1 : range.first;
  const last = end - 1 - index < margin && range.last < lastChunk ? range.last + 1 : range.last;
  return first === range.first && last === range.last ? range : { first, last };
}

/** A guide window for one channel's programme: start (epoch ms) and length in hours (the provider allows 12 at most). */
export interface ScheduleWindow {
  from: number;
  hours: number;
}

/**
 * The windows that make up a channel's programme in the overlay: a day back when the channel has recordings (that is
 * as far as the app keeps past programmes, issue #226), the last 3 hours otherwise, and about a day ahead.
 */
export function scheduleWindows(now: number, hasCatchup: boolean): ScheduleWindow[] {
  const start = floorToSlot(now - (hasCatchup ? 24 : 3) * 3600_000);
  const end = now + 24 * 3600_000;
  const windows: ScheduleWindow[] = [];
  for (let from = start; from < end; from += 12 * 3600_000) windows.push({ from, hours: 12 });
  return windows;
}

/** The programmes of several windows as one list: each once, in time order. */
export function mergeSchedule(lists: readonly (readonly EpgListing[])[]): EpgListing[] {
  const byStart = new Map<string, EpgListing>();
  for (const list of lists) for (const programme of list) if (!byStart.has(programme.start)) byStart.set(programme.start, programme);
  return [...byStart.values()].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

/** "Yesterday", "Today", "Tomorrow" or the date, for the day headings in a channel's programme. */
export function scheduleDay(ms: number, now: number, locale?: string): string {
  const day = (at: number) => {
    const date = new Date(at);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
  };
  const diff = day(ms) - day(now);
  if (diff === 0) return t('Today');
  if (diff === -1) return t('Yesterday');
  if (diff === 1) return t('Tomorrow');
  return new Date(ms).toLocaleDateString(locale ?? intlLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
}

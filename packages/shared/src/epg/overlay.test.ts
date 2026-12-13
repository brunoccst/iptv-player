import { describe, expect, it } from 'vitest';
import type { EpgListing } from '../api/types';
import { floorToSlot } from './guide';
import { chunksAround, growChunks, mergeSchedule, scheduleDay, scheduleWindows } from './overlay';

const show = (title: string, start: string): EpgListing => ({ title, description: null, start, end: start });

describe('channel overlay', () => {
  it('loads the blocks of 20 channels within 20 of the playing one (issue #339)', () => {
    expect(chunksAround(0, 300)).toEqual({ first: 0, last: 1 });
    expect(chunksAround(119, 300)).toEqual({ first: 4, last: 6 });
    expect(chunksAround(299, 300)).toEqual({ first: 13, last: 14 });
    expect(chunksAround(5, 8)).toEqual({ first: 0, last: 0 });
    expect(chunksAround(-1, 30)).toEqual({ first: 0, last: 1 });
    expect(chunksAround(0, 0)).toEqual({ first: 0, last: -1 });
  });

  it('grows by a block when the focus comes within 5 channels of either end', () => {
    const range = { first: 4, last: 6 };
    expect(growChunks(range, 100, 300)).toBe(range);
    expect(growChunks(range, 84, 300)).toEqual({ first: 3, last: 6 });
    expect(growChunks(range, 136, 300)).toEqual({ first: 4, last: 7 });
    // Nothing more at the top or the end of the category.
    expect(growChunks({ first: 0, last: 1 }, 1, 40)).toEqual({ first: 0, last: 1 });
  });

  it("covers a channel's programme in windows of 12 hours: a day back with recordings, 3 hours without", () => {
    const now = Date.parse('2026-12-13T17:20:00Z');
    const withRecordings = scheduleWindows(now, true);
    expect(withRecordings[0]!.from).toBe(floorToSlot(now - 24 * 3600_000));
    expect(withRecordings.every((w) => w.hours === 12)).toBe(true);
    expect(withRecordings.at(-1)!.from + 12 * 3600_000).toBeGreaterThanOrEqual(now + 24 * 3600_000);
    expect(scheduleWindows(now, false)[0]!.from).toBe(floorToSlot(now - 3 * 3600_000));
  });

  it('merges the windows into one list in time order, each programme once', () => {
    const a = show('A', '2026-12-13T10:00:00Z');
    const b = show('B', '2026-12-13T11:00:00Z');
    const c = show('C', '2026-12-13T12:00:00Z');
    expect(
      mergeSchedule([
        [b, c],
        [a, b],
      ]).map((p) => p.title),
    ).toEqual(['A', 'B', 'C']);
  });

  it('names the days around today', () => {
    const now = new Date(2026, 11, 13, 18, 0).getTime();
    expect(scheduleDay(new Date(2026, 11, 13, 0, 30).getTime(), now)).toBe('Today');
    expect(scheduleDay(new Date(2026, 11, 12, 23, 0).getTime(), now)).toBe('Yesterday');
    expect(scheduleDay(new Date(2026, 11, 14, 6, 0).getTime(), now)).toBe('Tomorrow');
    expect(scheduleDay(new Date(2026, 11, 16, 6, 0).getTime(), now, 'en-GB')).toMatch(/16/);
  });
});

import { describe, expect, it } from 'vitest';
import { isFavoriteChannel, MAX_FAVORITE_CHANNELS, toggleFavoriteChannel } from './favoriteChannels';

const channel = (id: string) => ({ id, name: `Channel ${id}`, logoUrl: null, categoryId: '1', number: Number(id) });

describe('favorite channels', () => {
  it('adds a channel first, keeping only what a favorite holds, and removes it on the second toggle', () => {
    const added = toggleFavoriteChannel([channel('1')], { ...channel('2'), hasCatchup: true } as never);
    expect(added).toEqual([channel('2'), channel('1')]);
    expect(isFavoriteChannel(added, '2')).toBe(true);
    expect(toggleFavoriteChannel(added, channel('2'))).toEqual([channel('1')]);
  });

  it(`holds at most ${MAX_FAVORITE_CHANNELS}`, () => {
    const full = Array.from({ length: MAX_FAVORITE_CHANNELS }, (_, i) => channel(String(i)));
    const next = toggleFavoriteChannel(full, channel('999'));
    expect(next).toHaveLength(MAX_FAVORITE_CHANNELS);
    expect(next[0]!.id).toBe('999');
  });
});

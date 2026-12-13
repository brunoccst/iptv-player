import { createStore } from 'zustand/vanilla';
import type { ApiClient } from '../api/apiClient';
import type { CatalogSection, LiveChannel, MediaCategory } from '../api/types';
import { createResourceLoader, type LoadOptions, type Resource } from './resource';

/** Raw provider catalog: categories for all sections and live channels. VOD/series lists come from the library store. */
export interface CatalogState {
  categories: Record<string, Resource<MediaCategory[]>>;
  liveChannels: Record<string, Resource<LiveChannel[]>>;
  /** Live channels per category id (the Live TV sidebar's counts), under the key `live`. */
  liveCounts: Record<string, Resource<Record<string, number>>>;
  loadCategories(section: CatalogSection, options?: LoadOptions): Promise<MediaCategory[] | null>;
  /** `categoryId` null loads every channel. */
  loadLiveChannels(categoryId: string | null, options?: LoadOptions): Promise<LiveChannel[] | null>;
  /** Just these channels, in this order (Live TV's favourites), without loading the whole list. */
  loadLiveChannelsByIds(ids: string[], options?: LoadOptions): Promise<LiveChannel[] | null>;
  /** How many channels each live category holds; empty where the client cannot count them cheaply. */
  loadLiveCounts(options?: LoadOptions): Promise<Record<string, number> | null>;
  reset(): void;
}

export const ALL_CATEGORIES_KEY = '*';

export function createCatalogStore({ api }: { api: ApiClient }) {
  return createStore<CatalogState>()((set, get) => {
    const categoryLoader = createResourceLoader<MediaCategory[]>(
      () => get().categories,
      (key, resource) => set({ categories: { ...get().categories, [key]: resource } }),
    );
    const channelLoader = createResourceLoader<LiveChannel[]>(
      () => get().liveChannels,
      (key, resource) => set({ liveChannels: { ...get().liveChannels, [key]: resource } }),
    );
    const countLoader = createResourceLoader<Record<string, number>>(
      () => get().liveCounts,
      (key, resource) => set({ liveCounts: { ...get().liveCounts, [key]: resource } }),
    );

    return {
      categories: {},
      liveChannels: {},
      liveCounts: {},
      loadCategories: (section, options) => categoryLoader.load(section, () => api.catalog.categories(section), options),
      loadLiveChannels: (categoryId, options) =>
        channelLoader.load(categoryId ?? ALL_CATEGORIES_KEY, () => api.catalog.liveChannels(categoryId), options),
      loadLiveChannelsByIds: (ids, options) =>
        channelLoader.load(
          `ids:${ids.join(',')}`,
          async () => {
            if (!ids.length) return [];
            const found = new Map((await api.catalog.liveChannels(null, undefined, { ids })).map((channel) => [channel.id, channel]));
            return ids.flatMap((id) => found.get(id) ?? []);
          },
          options,
        ),
      loadLiveCounts: (options) => countLoader.load('live', async () => (await api.catalog.liveChannelCounts?.()) ?? {}, options),
      reset: () => {
        categoryLoader.invalidate();
        channelLoader.invalidate();
        countLoader.invalidate();
        set({ categories: {}, liveChannels: {}, liveCounts: {} });
      },
    };
  });
}

export type CatalogStore = ReturnType<typeof createCatalogStore>;

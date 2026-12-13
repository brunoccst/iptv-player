import { useEffect, useMemo, useState } from 'react';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import type { StoreApi } from 'zustand/vanilla';
import type { ApiError } from './api/errors';
import type { EpgChannelRow, EpgStatus } from './api/types';
import { EPG_DEFAULT_LIMIT, epgGridKey, type EpgGridRequest, type EpgState } from './stores/epgStore';
import { i18nStore, type UiLanguage } from './i18n/i18n';

/**
 * React binding for the vanilla stores: `useAppStore(stores.session, (s) => s.status)`.
 * Shallow comparison lets selectors return derived arrays/objects (`s.items ?? []`, `.filter(...)`) without
 * re-render loops: a new array with the same elements counts as unchanged.
 */
export function useAppStore<TState, TSlice>(store: StoreApi<TState>, selector: (state: TState) => TSlice): TSlice {
  return useStore(store, useShallow(selector));
}

/** The app's language (D-084). Apps key their root on it, so every text is drawn again when it changes. */
export function useUiLanguage(): UiLanguage {
  return useStore(i18nStore, (state) => state.language);
}

/** Current time in epoch ms, updated every `intervalMs` (guide "now" line, progress). */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export interface EpgGuideView {
  rows: EpgChannelRow[];
  status: EpgStatus | null;
  totalChannels: number;
  loading: boolean;
  error: ApiError | null;
}

/**
 * Guide pages 0..pageCount-1 for one category + window, concatenated. Each page polls while the first
 * download runs (`watchGrid`); a `refresh()` restarts the watchers.
 */
export function useEpgGuide(
  store: StoreApi<EpgState>,
  window: Pick<EpgGridRequest, 'categoryId' | 'from' | 'hours' | 'channelIds'>,
  pageCount = 1,
  limit = EPG_DEFAULT_LIMIT,
): EpgGuideView {
  const { categoryId, from, hours } = window;
  // Compared by value, so a new array with the same ids does not ask again.
  const channelKey = window.channelIds ? window.channelIds.join(',') : null;
  const requests = useMemo(
    () =>
      Array.from({ length: Math.max(1, pageCount) }, (_, page) => ({
        categoryId,
        from,
        hours,
        offset: page * limit,
        limit,
        ...(channelKey !== null ? { channelIds: channelKey ? channelKey.split(',') : [] } : {}),
      })),
    [categoryId, from, hours, pageCount, limit, channelKey],
  );

  return useEpgGrids(store, requests);
}

/**
 * Any guide pages, concatenated in order: each loads (and polls while the first download runs) while it is in
 * `requests`. Pass a memoized array; pages already loaded stay cached when the list grows.
 */
export function useEpgGrids(store: StoreApi<EpgState>, requests: readonly EpgGridRequest[]): EpgGuideView {
  const revision = useStore(store, (s) => s.revision);
  useEffect(() => {
    const stops = requests.map((request) => store.getState().watchGrid(request));
    return () => stops.forEach((stop) => stop());
  }, [store, requests, revision]);

  const resources = useAppStore(store, (s) => requests.map((request) => s.grids[epgGridKey(request)]));
  return useMemo(() => {
    const first = resources[0];
    return {
      rows: resources.flatMap((resource) => resource?.data?.channels ?? []),
      status: first?.data?.status ?? null,
      totalChannels: first?.data?.totalChannels ?? 0,
      loading: resources.some((resource) => !resource || (resource.status === 'loading' && !resource.data)),
      error: resources.find((resource) => resource?.error)?.error ?? null,
    };
  }, [resources]);
}

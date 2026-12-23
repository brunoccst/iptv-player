import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ApiClient, LibraryListQuery } from '../api/apiClient';
import type { LibraryStatusProgress } from '../api/types';
import { createMemoryStorage } from '../stores/storage';
import { createFakePanel } from '../testing/fakePanel';
import { appLog } from '../utils/logger';
import { createLibraryStore, isLibraryProcessing, libraryRowsStale } from '../stores/libraryStore';
import { createNodeSqlDatabase } from '../testing/nodeSqlDatabase';
import { withUserDatabase } from '../stores/databaseStorage';
import { createDirectApiClient } from './directApiClient';
import type { SqlDatabase } from './sqlLibrary';
import { savedItem, type NormalizerItem } from './normalizer/pipeline';
import { readRemovals, removalsKey } from './removals';
import { createXtreamClient, type ListPiece, type ListReader } from './xtream';

const login = { serverUrl: 'panel.test:8080', username: 'demo', password: 'demo' };

/** Each test runs twice: the library in memory (a browser) and in SQLite (TV, phone and desktop, D-121). */
let databaseMode = false;
/** Moves the clients' clock forward (saved copies growing old). */
let clockShiftMs = 0;
const newStorages = () => ({
  secure: createMemoryStorage(),
  data: createMemoryStorage(),
  db: databaseMode ? createNodeSqlDatabase() : undefined,
});

function setup(
  panel = createFakePanel(),
  storages: {
    secure: ReturnType<typeof createMemoryStorage>;
    data: ReturnType<typeof createMemoryStorage>;
    db?: SqlDatabase;
  } = newStorages(),
) {
  let ids = 0;
  // In the database mode, profiles, progress and My List are in the database too (D-121).
  const kept = withUserDatabase({ secure: storages.secure, data: storages.data }, storages.db);
  const api = createDirectApiClient({
    appName: 'Test',
    secureStorage: kept.secure,
    dataStorage: kept.data,
    fetch: panel.fetch,
    userAgent: 'VLC/3',
    now: () => new Date(panel.nowSeconds * 1000 + 5 * 60_000 + clockShiftMs),
    randomId: () => `id-${++ids}`,
    snapshotSaveMs: 0,
    libraryDb: storages.db,
  });
  return { api, panel, storages };
}

/** Waits for the background library build that login starts. */
async function libraryReady(api: ApiClient) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const statuses = await api.library.status();
    if (statuses.every((status) => status.jobStatus === 'done' || status.jobStatus === 'failed')) return statuses;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('library did not finish');
}

describe.each([
  ['in memory', false],
  ['in the database', true],
])('createDirectApiClient (library %s)', (_mode, useDatabase) => {
  beforeAll(() => {
    databaseMode = useDatabase;
  });

  it('signs in against the provider, creates a default profile and keeps the password out of the result', async () => {
    const { api } = setup();
    const response = await api.auth.login(login);

    expect(response.account).toMatchObject({
      providerType: 'xtream',
      serverUrl: 'http://panel.test:8080/',
      username: 'demo',
      maxConnections: 2,
    });
    expect(response.account.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5/);
    expect(response.profiles).toEqual([{ id: 'id-1', name: 'demo', avatarKey: null, isKids: false }]);
    expect(JSON.stringify(response)).not.toContain('"password"');
    await expect(setup().api.auth.login({ ...login, password: 'wrong' })).rejects.toMatchObject({
      status: 401,
      code: 'invalid_provider_credentials',
    });
  });

  it('changes the server and password without signing out, keeping the account (DECISIONS.md#d-228)', async () => {
    const { api, panel, storages } = setup();
    const { account, profiles } = await api.auth.login(login);
    expect(await api.auth.credentials()).toMatchObject({ serverUrl: 'http://panel.test:8080/', username: 'demo', password: 'demo' });

    await expect(api.auth.updateCredentials({ ...login, password: 'wrong' })).rejects.toMatchObject({ status: 401 });
    expect((await api.auth.credentials()).password).toBe('demo');

    const updated = await api.auth.updateCredentials({ ...login, serverUrl: 'panel2.test:8080' });
    expect(updated).toMatchObject({ id: account.id, serverUrl: 'http://panel2.test:8080/', username: 'demo' });
    const restarted = setup(panel, storages);
    expect(await restarted.api.auth.credentials()).toMatchObject({ serverUrl: 'http://panel2.test:8080/' });
    expect(await restarted.api.auth.me()).toMatchObject({ id: account.id });
    expect(await restarted.api.profiles.list()).toEqual(profiles);
  });

  it('restores the session from storage and answers 401 when signed out', async () => {
    const first = setup();
    await expect(first.api.auth.me()).rejects.toMatchObject({ status: 401 });
    const { account } = await first.api.auth.login(login);

    const restarted = setup(first.panel, first.storages);
    expect(await restarted.api.auth.me()).toEqual(account);
    await restarted.api.auth.logout();
    await expect(restarted.api.auth.me()).rejects.toMatchObject({ status: 401 });
  });

  it('keeps My List per profile on the device (D-055)', async () => {
    const { api } = setup();
    const { profiles } = await api.auth.login(login);
    const profileId = profiles[0]!.id;
    await api.watchlist.add(profileId, 'movies', 'm1', { title: 'Heat', year: 1995, posterUrl: null });
    await api.watchlist.add(profileId, 'series', 's1', { title: 'Dark', year: null, posterUrl: null });
    await api.watchlist.add(profileId, 'movies', 'm1', { title: 'Heat (1995)', year: 1995, posterUrl: null });
    expect((await api.watchlist.list(profileId)).map((item) => [item.masterId, item.title])).toEqual([
      ['m1', 'Heat (1995)'],
      ['s1', 'Dark'],
    ]);
    await api.watchlist.remove(profileId, 'movies', 'm1');
    expect((await api.watchlist.list(profileId)).map((item) => item.masterId)).toEqual(['s1']);
  });

  it('records removals, so syncing does not bring them back (issue #227)', async () => {
    const { api, storages } = setup();
    const { profiles, account } = await api.auth.login(login);
    const profileId = profiles[0]!.id;
    await api.watchlist.add(profileId, 'movies', 'm1', { title: 'Heat', year: 1995, posterUrl: null });
    await api.watchlist.remove(profileId, 'movies', 'm1');
    await api.progress.save(profileId, 'movie', '101', { title: 'Big Test Movie', positionSeconds: 40, durationSeconds: 60 });
    await api.progress.remove(profileId, 'movie', '101');
    const guest = await api.profiles.create({ name: 'Guest', isKids: false });
    await api.profiles.remove(guest.id);
    const removals = readRemovals(await storages.data.getItem(removalsKey(account.id)));
    expect(Object.keys(removals.watchlist[profileId]!)).toEqual(['movies:m1']);
    expect(Object.keys(removals.progress[profileId]!)).toEqual(['movie:101']);
    expect(Object.keys(removals.profiles)).toEqual([guest.id]);
  });

  it('checks the account with the provider on restore (D-050)', async () => {
    const first = setup();
    await first.api.auth.login(login);
    const renewed = first.panel.nowSeconds + 90 * 24 * 3600;
    first.panel.setAccount('Active', renewed);

    const restarted = setup(first.panel, first.storages);
    expect((await restarted.api.auth.me()).expiresAt).toBe(new Date(renewed * 1000).toISOString());

    first.panel.setAccount('Expired');
    await expect(setup(first.panel, first.storages).api.auth.me()).rejects.toMatchObject({ status: 401 });

    first.panel.setAccount('Active');
    first.panel.offline();
    const offline = await setup(first.panel, first.storages)
      .api.auth.me()
      .then(
        () => null,
        (error: { status: number }) => error.status,
      );
    expect(offline).not.toBeNull();
    expect(offline).not.toBe(401);
  });

  it('builds the deduplicated library on the device and serves it offline after a restart', async () => {
    const { api, panel, storages } = setup();
    await api.auth.login(login);
    const statuses = await libraryReady(api);
    expect(statuses.map(({ mediaKind, jobStatus, masterCount, itemCount }) => [mediaKind, jobStatus, masterCount, itemCount])).toEqual([
      ['movie', 'done', 2, 3],
      ['series', 'done', 1, 1],
    ]);

    const page = await api.library.list('movies');
    expect(page.total).toBe(2);
    expect(page.items.map((card) => [card.title, card.year, card.variantCount, card.bestQuality])).toEqual([
      ['Another Film', 2019, 1, null],
      ['Big Test Movie', 2020, 2, '4K'],
    ]);
    expect(page.sorts).toEqual(['added', 'title', 'released', 'rating']);
    const titles = async (query: LibraryListQuery) => (await api.library.list('movies', query)).items.map((card) => card.title);
    expect(await titles({ order: 'asc' })).toEqual(['Big Test Movie', 'Another Film']);
    expect(await titles({ sort: 'title', order: 'desc' })).toEqual(['Big Test Movie', 'Another Film']);
    expect(await titles({ sort: 'released' })).toEqual(['Big Test Movie', 'Another Film']);
    expect((await api.library.list('movies', { search: 'big' })).total).toBe(1);
    expect((await api.library.list('movies', { categoryIds: ['11', 'x'] })).items.map((card) => card.title)).toEqual(['Big Test Movie']);
    expect((await api.library.list('movies', { categoryIds: ['x'] })).total).toBe(0);
    expect((await api.library.list('movies', { categoryId: '11' })).items.map((card) => card.title)).toEqual(['Big Test Movie']);
    // Language filter (D-063): audio from "EN - …", subtitles from "SUB ITA"; unknown codes mean "all".
    expect(await titles({ language: 'ENG' })).toEqual(['Big Test Movie']);
    expect(await titles({ language: 'ita' })).toEqual(['Another Film']);
    expect(await titles({ language: 'GER' })).toEqual([]);
    expect(await titles({ language: 'GER,ita' })).toEqual(['Another Film']);
    expect(await titles({ language: 'ENG, ITA' })).toHaveLength(2);
    expect(await titles({ language: null })).toHaveLength(2);
    expect(await titles({ language: 'not-a-code' })).toHaveLength(2);
    // Hidden categories (D-110): a title goes only when every version is in one; search still finds it.
    expect(await titles({ hiddenCategoryIds: ['10'] })).toEqual(['Big Test Movie']);
    expect(await titles({ hiddenCategoryIds: ['10', '11'] })).toEqual([]);
    expect((await api.library.list('movies', { search: 'another', hiddenCategoryIds: ['10'] })).total).toBe(1);
    // Category hint (D-063): a version without a language in its name passes in a hinted category.
    expect(await titles({ language: 'GER', languageCategoryIds: ['10'] })).toEqual(['Big Test Movie']);
    expect(await titles({ language: 'GER', languageCategoryIds: ['11'] })).toEqual([]);
    expect(await titles({ language: 'ita', languageCategoryIds: ['10'] })).toEqual(['Another Film', 'Big Test Movie']);
    expect((await api.library.list('series')).items[0]).toMatchObject({ title: 'Test Series', year: 2021 });

    const details = await api.library.get('movies', page.items[1]!.id);
    expect(details.variants.map((variant) => [variant.streamId, variant.label])).toEqual([
      ['101', '4K · ENG'],
      ['102', '1080p'],
    ]);
    await expect(api.library.get('movies', 'missing')).rejects.toMatchObject({ status: 404 });

    panel.offline();
    const restarted = setup(panel, storages).api;
    expect((await restarted.library.list('movies')).total).toBe(2);
  });

  it('reports download and grouping progress while the library builds; series do not wait for movies', async () => {
    const panel = createFakePanel();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const slowMovies = (async (url: string, init?: RequestInit) => {
      if (url.includes('action=get_vod_streams')) await gate;
      return panel.fetch(url, init);
    }) as typeof globalThis.fetch;
    const { api } = setup({ ...panel, fetch: slowMovies });
    await api.auth.login(login);
    const stageOf = async (kind: string) => {
      const status = (await api.library.status()).find((item) => item.mediaKind === kind) as {
        stage?: string | null;
        jobStatus: string | null;
      };
      return status.stage ?? status.jobStatus;
    };
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await stageOf('movie')).toBe('downloading');
    // Series do not wait for the movie list: they are grouped and ready as soon as their own list is in (D-093).
    for (let attempt = 0; attempt < 50 && (await stageOf('series')) !== 'done'; attempt++) await new Promise((r) => setTimeout(r, 5));
    expect(await stageOf('series')).toBe('done');
    expect((await api.library.list('series')).total).toBeGreaterThan(0);
    expect(await stageOf('movie')).toBe('downloading');

    release();
    await libraryReady(api);
    expect(await stageOf('movie')).toBe('done');
    expect((await api.library.status()).find((item) => item.mediaKind === 'movie')).toMatchObject({ itemCount: 3, parsedCount: 3 });
  });

  it('with a database, live channels and the guide wait until the library is updated (D-135)', async () => {
    if (!useDatabase) return;
    const panel = createFakePanel();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const asked: string[] = [];
    const fetch = (async (url: string, init?: RequestInit) => {
      asked.push(new URL(url).searchParams.get('action') ?? new URL(url).pathname);
      if (url.includes('action=get_vod_streams')) await gate;
      return panel.fetch(url, init);
    }) as typeof globalThis.fetch;
    const { api, storages } = setup({ ...panel, fetch });
    await api.auth.login(login);
    // A screen asks for live channels while the movies download: a first list is wanted now, not after the library.
    expect(await api.catalog.liveChannels(null)).toHaveLength(panel.channels.length);
    const lists = () => asked.filter((action) => action === 'get_live_streams').length;
    expect(lists()).toBe(1);
    release();
    await libraryReady(api);
    // The update refreshes the saved channels and the guide once the library is done (D-121, issue #119).
    for (let attempt = 0; attempt < 100 && !asked.includes('/xmltv.php'); attempt++) await new Promise((r) => setTimeout(r, 5));
    expect(lists()).toBe(2);
    expect(asked.indexOf('/xmltv.php')).toBeGreaterThan(asked.lastIndexOf('get_vod_streams'));

    // A day later, after a restart: a screen asks for live channels during an update. The saved list answers, and
    // its refresh waits for the update (once, with the update's own).
    let hold!: () => void;
    const held = new Promise<void>((resolve) => (hold = resolve));
    clockShiftMs = 2 * 24 * 3600_000;
    try {
      const before = lists();
      const { api: restarted } = setup(
        {
          ...panel,
          fetch: (async (url: string, init?: RequestInit) => {
            asked.push(new URL(url).searchParams.get('action') ?? new URL(url).pathname);
            if (url.includes('action=get_vod_streams')) await held;
            return panel.fetch(url, init);
          }) as typeof globalThis.fetch,
        },
        storages,
      );
      await restarted.auth.me();
      await restarted.library.sync();
      expect(await restarted.catalog.liveChannels(null)).toHaveLength(panel.channels.length);
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(lists()).toBe(before);
      hold();
      await libraryReady(restarted);
      for (let attempt = 0; attempt < 100 && lists() === before; attempt++) await new Promise((r) => setTimeout(r, 5));
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(lists()).toBe(before + 1);
    } finally {
      clockShiftMs = 0;
    }
  });

  it('"Update library" stops a guide still downloading, and downloads it again after the library (D-135)', async () => {
    if (!useDatabase) return;
    const panel = createFakePanel();
    const guides: { aborted: boolean }[] = [];
    const fetch = (async (url: string, init?: RequestInit) => {
      if (url.includes('xmltv.php') && guides.length === 0) {
        // The first guide download hangs until it is stopped.
        const guide = { aborted: false };
        guides.push(guide);
        return new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener('abort', () => {
            guide.aborted = true;
            reject(new DOMException('aborted', 'AbortError'));
          }),
        );
      }
      if (url.includes('xmltv.php')) guides.push({ aborted: false });
      return panel.fetch(url, init);
    }) as typeof globalThis.fetch;
    const { api } = setup({ ...panel, fetch });
    await api.auth.login(login);
    await libraryReady(api);
    await vi.waitFor(() => expect(guides).toHaveLength(1));
    const logged = new Set(appLog.entries());
    await api.library.sync();
    await vi.waitFor(() => expect(guides[0]!.aborted).toBe(true));
    await libraryReady(api);
    await vi.waitFor(() => expect(guides).toHaveLength(2));
    expect(guides[1]!.aborted).toBe(false);
    const messages = appLog
      .entries()
      .filter((entry) => !logged.has(entry))
      .map((entry) => entry.message);
    expect(messages).toContain('guide: stopped for the library update; downloaded again after it');
    await vi.waitFor(() =>
      expect(
        appLog.entries().some((entry) => !logged.has(entry) && /^guide: \d+ programmes of the next two days saved/.test(entry.message)),
      ).toBe(true),
    );
  });

  it('native code saves the movie and series lists straight into the database (D-135)', async () => {
    if (!useDatabase) return;
    const panel = createFakePanel();
    const storages = newStorages();
    const asked: string[] = [];
    const saves: { kind: string; table: string }[] = [];
    // A fake native reader: lists it is asked to save go into the items table, as the TV's code does.
    const pieces = new Map<number, ListPiece[]>();
    let nextId = 1;
    const reader: ListReader = {
      saves: true,
      open: async (url, _headers, _timeoutMs, _batchChars, _guide, save) => {
        asked.push(new URL(url).searchParams.get('action') ?? '');
        const id = nextId++;
        const text = await (await panel.fetch(url)).text();
        if (!save) {
          pieces.set(id, [
            { kind: 'batch', text: text.slice(1, -1) },
            { kind: 'end', chars: text.length },
          ]);
          return { id, status: 200 };
        }
        saves.push(save);
        const plain = createXtreamClient(
          { serverUrl: 'http://panel.test:8080/', username: 'demo', password: 'demo' },
          { fetch: panel.fetch },
        );
        const items: NormalizerItem[] =
          save.kind === 'movie'
            ? (await plain.movies()).map((m) => ({ ...m, releaseDate: null, addedAt: m.addedAt ? Date.parse(m.addedAt) / 1000 : null }))
            : (await plain.series()).map((x) => ({
                ...x,
                containerExtension: null,
                addedAt: x.lastModifiedAt ? Date.parse(x.lastModifiedAt) / 1000 : null,
              }));
        const rows = items.flatMap((item) => {
          const saved = savedItem(item);
          return saved
            ? [
                [
                  saved.streamId,
                  saved.name,
                  saved.categoryId,
                  saved.posterUrl,
                  saved.rating,
                  saved.addedAt,
                  saved.released,
                  saved.containerExtension,
                  saved.tmdbId,
                  saved.releaseYear,
                ],
              ]
            : [];
        });
        await storages.db!.run([
          {
            sql: `INSERT INTO ${save.table} (sid, name, cat, poster, rating, added, released, ext, tmdb, ryear) VALUES (?,?,?,?,?,?,?,?,?,?)`,
            rows,
          },
        ]);
        pieces.set(id, [{ kind: 'end', chars: text.length, saved: rows.length, tmdb: 0 }]);
        return { id, status: 200 };
      },
      next: async (id) => pieces.get(id)?.shift() ?? { kind: 'error', message: 'closed' },
      close: (id) => void pieces.delete(id),
    };
    const kept = withUserDatabase({ secure: storages.secure, data: storages.data }, storages.db);
    const api = createDirectApiClient({
      appName: 'Test',
      secureStorage: kept.secure,
      dataStorage: kept.data,
      fetch: panel.fetch,
      listReader: reader,
      now: () => new Date(panel.nowSeconds * 1000 + 5 * 60_000),
      snapshotSaveMs: 0,
      libraryDb: storages.db,
    });
    const logged = new Set(appLog.entries());
    await api.auth.login(login);
    const statuses = await libraryReady(api);
    expect(saves.map((save) => save.kind).sort()).toEqual(['movie', 'series']);
    expect(statuses.map(({ mediaKind, jobStatus, itemCount }) => [mediaKind, jobStatus, itemCount])).toEqual([
      ['movie', 'done', 3],
      ['series', 'done', 1],
    ]);
    const messages = appLog
      .entries()
      .filter((entry) => !logged.has(entry))
      .map((entry) => entry.message);
    expect(messages.some((message) => /^movie: 3 items downloaded and saved in \d+ s/.test(message))).toBe(true);
    // The same library as when the lists come to JavaScript.
    const plain = setup(panel).api;
    await plain.auth.login(login);
    await libraryReady(plain);
    for (const section of ['movies', 'series'] as const)
      expect(await api.library.list(section, { limit: 500 })).toEqual(await plain.library.list(section, { limit: 500 }));
  });

  it('Refresh library reuses the saved titles that did not change, after a restart too (D-135)', async () => {
    const first = setup();
    await first.api.auth.login(login);
    await libraryReady(first.api);
    const before = await first.api.library.list('movies');

    const restarted = setup(first.panel, first.storages).api;
    const logged = new Set(appLog.entries());
    await restarted.auth.me();
    await restarted.library.sync();
    await libraryReady(restarted);
    const messages = appLog
      .entries()
      .filter((entry) => !logged.has(entry))
      .map((entry) => entry.message);
    // The database knows the same list by its fingerprint (D-135); in memory, unchanged titles are kept as they were.
    const reused = useDatabase
      ? /^movie: the same list as last time, nothing to compare$/
      : /^movie: grouped into 2 titles in \d+ ms, 3 names and 2 titles unchanged$/;
    expect(messages.filter((message) => reused.test(message))).toHaveLength(1);
    expect(await restarted.library.list('movies')).toEqual(before);
  });

  it('sync answers once the update shows as processing (the first "Refresh library" seemed to do nothing, D-119)', async () => {
    const panel = createFakePanel();
    // The movie list answers only when the test says so: the update is still running when the status is read.
    let release: () => void = () => undefined;
    let hold = false;
    const fetch = panel.fetch;
    panel.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      if (hold && String(input).includes('get_vod_streams')) await new Promise<void>((resolve) => (release = resolve));
      return fetch(input, init);
    }) as typeof panel.fetch;
    const { api } = setup(panel);
    await api.auth.login(login);
    await libraryReady(api);
    // The login's update marks itself done a moment before it ends: let it end, so the refresh starts a new one.
    await new Promise((resolve) => setTimeout(resolve, 50));
    hold = true;
    await api.library.sync();
    // Movies are held, so they are still processing (series may already be done).
    expect((await api.library.status()).find((status) => status.mediaKind === 'movie')?.jobStatus).toBe('processing');
    hold = false;
    release();
    await libraryReady(api);
  });

  it('a refresh reports what changed: nothing, an added title, a removed one (D-119)', async () => {
    const { api, panel } = setup();
    await api.auth.login(login);
    await libraryReady(api);
    const movieChanges = async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      await api.library.sync();
      const statuses = (await libraryReady(api)) as LibraryStatusProgress[];
      return statuses.find((status) => status.mediaKind === 'movie')?.changes;
    };
    expect(await movieChanges()).toEqual({ added: 0, changed: 0, removed: 0 });
    panel.movies.push({ ...panel.movies[0]!, stream_id: 999, name: 'EN - A Brand New Film (2026)' });
    expect(await movieChanges()).toEqual({ added: 1, changed: 0, removed: 0 });
    panel.movies.pop();
    expect(await movieChanges()).toEqual({ added: 0, changed: 0, removed: 1 });
  });

  it('My List and progress follow a title the provider renamed, by its items (issue #216)', async () => {
    const { api, panel } = setup();
    const { profiles } = await api.auth.login(login);
    const profileId = profiles[0]!.id;
    await libraryReady(api);
    const idOf = async (title: string) =>
      (await api.library.list('movies', { search: title })).items.find((card) => card.title.startsWith(title))?.id;
    const before = (await idOf('Another Film'))!;
    await api.watchlist.add(profileId, 'movies', before, { title: 'Another Film', year: 2019 });
    await api.progress.save(profileId, 'movie', '103', {
      title: 'Another Film',
      masterId: before,
      positionSeconds: 30,
      durationSeconds: 90,
    });
    expect((await api.watchlist.list(profileId))[0]).toMatchObject({ masterId: before, streamIds: ['103'] });

    // The provider renames it: a new title id.
    panel.movies[2]!.name = 'Another Great Film (2019) SUB ITA';
    await new Promise((resolve) => setTimeout(resolve, 50));
    await api.library.sync();
    await libraryReady(api);
    const after = (await idOf('Another Great Film'))!;
    expect(after).not.toBe(before);

    expect((await api.watchlist.list(profileId)).map((item) => item.masterId)).toEqual([after]);
    expect((await api.progress.list(profileId)).map((item) => item.masterId)).toEqual([after]);
    await expect(api.library.get('movies', after)).resolves.toMatchObject({ id: after });
  });

  it('reuses the saved library after a restart when many screens ask at once', async () => {
    const first = setup();
    await first.api.auth.login(login);
    await libraryReady(first.api);
    const downloads = () => first.panel.calls.filter((url) => url.includes('action=get_vod_streams')).length;
    const before = downloads();

    const restarted = setup(first.panel, first.storages).api;
    const [, statuses, page] = await Promise.all([restarted.auth.me(), restarted.library.status(), restarted.library.list('movies')]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(statuses.map((status) => status.jobStatus)).toEqual(['done', 'done']);
    expect(page.total).toBe(2);
    expect(downloads()).toBe(before);
  });

  it("a saved library's daily update waits until the first list answered (D-242)", async () => {
    const first = setup();
    await first.api.auth.login(login);
    await libraryReady(first.api);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const downloads = () => first.panel.calls.filter((url) => url.includes('action=get_vod_streams')).length;
    const before = downloads();
    clockShiftMs = 2 * 24 * 3600_000;
    try {
      const restarted = setup(first.panel, first.storages).api;
      await restarted.auth.me();
      // A status read finds the library old, but Home has not listed anything yet: nothing downloads.
      await restarted.library.status();
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(downloads()).toBe(before);
      // Home's first row answers from the saved library; then the update starts (once).
      expect((await restarted.library.list('movies', { limit: 30 })).items.length).toBeGreaterThan(0);
      await restarted.library.list('series', { limit: 30 });
      for (let attempt = 0; attempt < 100 && downloads() === before; attempt++) await new Promise((r) => setTimeout(r, 5));
      await libraryReady(restarted);
      expect(downloads()).toBe(before + 1);
    } finally {
      clockShiftMs = 0;
    }
  });

  it.runIf(useDatabase)('works the lists’ filters out at the end of an update, so the first list does not (D-260)', async () => {
    const { api, panel } = setup();
    await api.auth.login(login);
    await libraryReady(api);
    const query = { hiddenCategoryIds: ['10'], limit: 30 };
    await api.library.list('movies', query);
    panel.movies.push({ ...panel.movies[0]!, stream_id: 999, name: 'EN - A Brand New Film (2026)', category_id: '11' });
    const logged = new Set(appLog.entries());
    const worked = () =>
      appLog.entries().filter((entry) => !logged.has(entry) && entry.message.startsWith("titles for the profile's lists worked out"));
    await api.library.sync();
    await libraryReady(api);
    expect(worked()).toHaveLength(1);
    await api.library.list('movies', query);
    expect(worked()).toHaveLength(1);
    expect(libraryRowsStale(await api.library.status())).toBe(true);
    // The same lists again: the rows on screen stay as they are.
    await api.library.sync();
    expect(libraryRowsStale(await libraryReady(api))).toBe(false);
  });

  it('tells the store when the delayed daily update starts, so it shows and reloads (D-260)', async () => {
    const first = setup();
    await first.api.auth.login(login);
    await libraryReady(first.api);
    await new Promise((resolve) => setTimeout(resolve, 20));
    clockShiftMs = 2 * 24 * 3600_000;
    try {
      const restarted = setup(first.panel, first.storages).api;
      await restarted.auth.me();
      const store = createLibraryStore({ api: restarted });
      const seen: boolean[] = [];
      store.subscribe((state) => seen.push(isLibraryProcessing(state.status.data ?? null)));
      // The app reads the status once: "done", so it stops asking. Home's first row then starts the update.
      await store.getState().refreshStatus();
      await restarted.library.list('movies', { limit: 30 });
      await vi.waitFor(() => expect(seen).toContain(true));
      await libraryReady(restarted);
    } finally {
      clockShiftMs = 0;
    }
  });

  // With the database there is no saved file to wait for: the next test.
  it.runIf(!useDatabase)('after a restart, Home answers from the snapshot while the saved library is still read (D-121)', async () => {
    const first = setup();
    await first.api.auth.login(login);
    await libraryReady(first.api);
    const hero = await first.api.library.list('movies', { limit: 30 });
    const row = await first.api.library.list('series', { limit: 10, categoryId: '20' });
    const details = await first.api.library.get('movies', hero.items[0]!.id);
    await new Promise((resolve) => setTimeout(resolve, 20));

    // A library read that never ends: only the snapshot can answer.
    const slowStorage = (data: typeof first.storages.data) => ({
      ...data,
      getItem: (key: string) => (key.startsWith('direct.library.') ? new Promise<string | null>(() => undefined) : data.getItem(key)),
    });
    const pending = <T>(promise: Promise<T>) => Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('pending'), 30))]);
    const restart = () => setup(first.panel, { secure: first.storages.secure, data: slowStorage(first.storages.data) }).api;

    const restarted = restart();
    // The same query with its fields in another order is the same list.
    expect(await restarted.library.list('series', { categoryId: '20', limit: 10 })).toEqual(row);
    expect(await restarted.library.list('movies', { limit: 30 })).toEqual(hero);
    expect(await restarted.library.get('movies', hero.items[0]!.id)).toEqual(details);
    // Anything else waits for the library.
    expect(await pending(restarted.library.list('movies', { limit: 30, search: 'big' }))).toBe('pending');
    expect(await pending(restarted.library.list('movies', { limit: 30, offset: 30 }))).toBe('pending');

    // A new library drops the answers from the old one before it is saved.
    first.panel.movies.push({ ...first.panel.movies[0]!, stream_id: 999, name: 'EN - A Brand New Film (2026)' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await first.api.library.sync();
    await libraryReady(first.api);
    expect(await pending(restart().library.list('movies', { limit: 30 }))).toBe('pending');
    // Asked again from the new library, it is kept again.
    const updated = await first.api.library.list('movies', { limit: 30 });
    expect(updated.total).toBe(hero.total + 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await restart().library.list('movies', { limit: 30 })).toEqual(updated);
  });

  it.runIf(useDatabase)(
    'a saved library file is not read: the database builds the library again; then no start reads a file (D-121, D-133)',
    async () => {
      // The app before D-121: the library in files.
      databaseMode = false;
      const first = setup();
      databaseMode = true;
      await first.api.auth.login(login);
      await libraryReady(first.api);
      const movies = await first.api.library.list('movies');
      const series = await first.api.library.list('series', { categoryId: '20' });
      const details = await first.api.library.get('movies', movies.items[1]!.id);
      const fileKeys = () => [...first.storages.data.data.keys()].filter((key) => key.startsWith('direct.library.'));
      expect(fileKeys()).toHaveLength(2);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const snapshots = () => [...first.storages.data.data.keys()].filter((key) => key.startsWith('direct.snapshot.'));
      expect(snapshots()).toHaveLength(1);

      // The update: the same storage, now with a database. The files are removed and the lists downloaded again.
      const db = createNodeSqlDatabase();
      const moved = setup(first.panel, { ...first.storages, db }).api;
      await moved.auth.me();
      await moved.library.sync();
      await libraryReady(moved);
      expect(await moved.library.list('movies')).toEqual(movies);
      expect(await moved.library.list('series', { categoryId: '20' })).toEqual(series);
      expect(await moved.library.get('movies', movies.items[1]!.id)).toEqual({
        ...details,
        regrouping: { merged: false, splitOff: false },
      });
      expect(fileKeys()).toEqual([]);
      // Home's snapshot is not needed with a database (D-121).
      expect(snapshots()).toEqual([]);
      expect((await moved.library.status()).map((status) => [status.jobStatus, status.masterCount])).toEqual([
        ['done', 2],
        ['done', 1],
      ]);

      // Next start: nothing is read from files (a file read would never end here), everything answers.
      const noFiles = {
        ...first.storages.data,
        getItem: (key: string) =>
          key.startsWith('direct.library.') ? new Promise<string | null>(() => undefined) : first.storages.data.getItem(key),
      };
      const restarted = setup(first.panel, { secure: first.storages.secure, data: noFiles as typeof first.storages.data, db }).api;
      expect(await restarted.library.list('movies', { search: 'big' })).toMatchObject({ total: 1 });
      expect(await restarted.library.list('movies', { offset: 1, limit: 1 })).toMatchObject({ total: 2, items: [movies.items[1]] });
      expect(await restarted.library.get('movies', movies.items[1]!.id)).toEqual({
        ...details,
        regrouping: { merged: false, splitOff: false },
      });
    },
  );

  it('keeps profiles on the device', async () => {
    const { api } = setup();
    await api.auth.login(login);
    const kids = await api.profiles.create({ name: ' Kids ', isKids: true });
    expect(kids).toMatchObject({ name: 'Kids', avatarKey: null, isKids: true });
    await expect(api.profiles.create({ name: 'KIDS', isKids: false })).rejects.toThrow("A profile named 'KIDS' already exists.");
    expect(await api.profiles.update(kids.id, { name: 'Children', isKids: true })).toMatchObject({ name: 'Children' });
    await expect(api.profiles.update('nope', { name: 'X', isKids: false })).rejects.toMatchObject({ status: 404 });
    for (const name of ['A', 'B', 'C']) await api.profiles.create({ name, isKids: false });
    await expect(api.profiles.create({ name: 'Sixth', isKids: false })).rejects.toThrow('at most 5 profiles');

    await api.profiles.remove(kids.id);
    expect((await api.profiles.list()).map((profile) => profile.name)).toEqual(['demo', 'A', 'B', 'C']);
  });

  it('refuses to delete the last profile', async () => {
    const { api } = setup();
    const { profiles } = await api.auth.login(login);
    await expect(api.profiles.remove(profiles[0]!.id)).rejects.toThrow('The last profile cannot be deleted.');
  });

  it('stores watch progress per profile, newest first', async () => {
    const { api } = setup();
    const { profiles } = await api.auth.login(login);
    const profileId = profiles[0]!.id;
    await api.progress.save(profileId, 'movie', '101', { title: 'Big Test Movie', positionSeconds: 40, durationSeconds: 60 });
    await api.progress.save(profileId, 'episode', 'e1', { title: 'Pilot', positionSeconds: -5, durationSeconds: 30, seriesId: '201' });
    const saved = await api.progress.save(profileId, 'movie', '101', { title: 'Big Test Movie', positionSeconds: 50, durationSeconds: 60 });

    expect(saved).toMatchObject({ kind: 'movie', itemId: '101', positionSeconds: 50, masterId: null });
    const list = await api.progress.list(profileId);
    expect(list.map((item) => [item.itemId, item.positionSeconds])).toEqual([
      ['101', 50],
      ['e1', 0],
    ]);
    expect(await api.progress.list(profileId, 1)).toHaveLength(1);
    await api.progress.remove(profileId, 'movie', '101');
    expect((await api.progress.list(profileId)).map((item) => item.itemId)).toEqual(['e1']);
    await expect(api.progress.list('other-profile')).rejects.toMatchObject({ status: 404 });
  });

  it('builds guide pages from the short EPG, clipped to the window', async () => {
    const { api, panel } = setup();
    await api.auth.login(login);
    const grid = await api.epg.grid({ hours: 1, limit: 2 });

    expect(grid).toMatchObject({ status: 'ready', totalChannels: 3, from: '2026-01-01T20:00:00.000Z', to: '2026-01-01T21:00:00.000Z' });
    expect(grid.channels.map((row) => [row.channel.name, row.programmes.map((programme) => programme.title)])).toEqual([
      ['News', ['Evening News', 'Late News']],
      ['Broken guide', []],
    ]);
    const epgCalls = panel.calls.filter((url) => url.includes('get_short_epg')).length;
    await api.epg.grid({ hours: 1, limit: 2 });
    expect(panel.calls.filter((url) => url.includes('get_short_epg'))).toHaveLength(epgCalls);
    expect((await api.epg.grid({ offset: 2 })).channels.map((row) => row.channel.name)).toEqual(['Sport']);
  });

  it('Live TV: channels by id, the guide of one channel, and counts per category', async () => {
    const panel = createFakePanel();
    Object.assign(panel.channels[0]!, { category_id: '5' });
    Object.assign(panel.channels[1]!, { category_id: '6' });
    Object.assign(panel.channels[2]!, { category_id: '6' });
    const { api } = setup(panel);
    await api.auth.login(login);

    const favourites = await api.catalog.liveChannels(null, undefined, { ids: ['3', '1'] });
    expect(favourites.map((channel) => channel.name).sort()).toEqual(['News', 'Sport']);

    const grid = await api.epg.grid({ hours: 1, channelIds: ['3'] });
    expect(grid.channels.map((row) => row.channel.name)).toEqual(['Sport']);
    expect(grid.totalChannels).toBe(1);
    const shortEpg = panel.calls.filter((url) => url.includes('get_short_epg')).length;
    expect((await api.epg.grid({ hours: 1, channelIds: [] })).channels).toEqual([]);
    expect(panel.calls.filter((url) => url.includes('get_short_epg'))).toHaveLength(shortEpg);

    // One query with a database; without one nothing is counted (the screen counts what it loads).
    expect(await api.catalog.liveChannelCounts!()).toEqual(useDatabase ? { '5': 1, '6': 2 } : {});
  });

  it("fills a channel's past programmes from its data table when it keeps recordings (issue #226)", async () => {
    const { api, panel } = setup();
    await api.auth.login(login);
    const from = new Date(panel.nowSeconds * 1000 - 4 * 3600_000).toISOString();
    const grid = await api.epg.grid({ from, hours: 5 });

    expect(grid.channels.map((row) => [row.channel.name, row.channel.hasCatchup, row.programmes.map((p) => p.title)])).toEqual([
      ['News', false, ['Old show', 'Evening News', 'Late News']],
      ['Broken guide', false, []],
      ['Sport', true, ['Match replay', 'Old show', 'Evening News', 'Late News']],
    ]);
    expect(panel.calls.filter((url) => url.includes('get_simple_data_table'))).toEqual([expect.stringContaining('stream_id=3')]);
    // The window from now needs nothing older than the short EPG.
    await api.epg.refresh();
    await api.epg.grid({});
    expect(panel.calls.filter((url) => url.includes('get_simple_data_table'))).toHaveLength(1);
  });

  it("finds a programme's description in the channel's own guide (issue #248)", async () => {
    const { api, panel } = setup();
    await api.auth.login(login);
    const start = new Date(panel.nowSeconds * 1000).toISOString();
    expect(await api.epg.description!('1', start)).toBe('Headlines of the day.');
    expect(await api.epg.description!('1', new Date(panel.nowSeconds * 1000 + 3600_000).toISOString())).toBeNull();
    expect(panel.calls.filter((url) => url.includes('get_simple_data_table'))).toHaveLength(1);
  });

  it.runIf(useDatabase)(
    'keeps categories, movie info, episodes and the guide in the database: no download after a restart, old copies offline (D-121)',
    async () => {
      const first = setup();
      await first.api.auth.login(login);
      const read = async (api: ApiClient) => ({
        categories: (await api.catalog.categories('movies')).map((category) => category.id),
        movie: (await api.catalog.movie('101')).plot ?? null,
        seasons: (await api.catalog.seriesDetails('201')).seasons.length,
        guide: (await api.epg.grid({ hours: 1, limit: 1 })).channels[0]!.programmes.map((programme) => programme.title),
      });
      const before = await read(first.api);
      expect(before.guide).toEqual(['Evening News', 'Late News']);
      await new Promise((resolve) => setTimeout(resolve, 20)); // the copies are saved in the background

      const asked = (action: string) => first.panel.calls.filter((url) => url.includes(`action=${action}`)).length;
      const counts = () => ['get_vod_categories', 'get_vod_info', 'get_series_info', 'get_short_epg'].map(asked);
      const downloaded = counts();
      const restarted = setup(first.panel, first.storages);
      expect(await read(restarted.api)).toEqual(before);
      expect(counts()).toEqual(downloaded);

      // Two weeks later and offline: every copy is old, the provider cannot answer, the old copies still do.
      clockShiftMs = 14 * 24 * 3600_000;
      try {
        first.panel.offline();
        const offline = setup(first.panel, first.storages);
        const { categories, movie, seasons } = await read(offline.api).catch(() => ({ categories: null, movie: null, seasons: null }));
        expect({ categories, movie, seasons }).toEqual({ categories: before.categories, movie: before.movie, seasons: before.seasons });
      } finally {
        clockShiftMs = 0;
      }
    },
  );

  it('reads a saved episode list without asking the provider (D-258)', async () => {
    const { api, panel } = setup();
    await api.auth.login(login);
    const asked = () => panel.calls.filter((url) => url.includes('action=get_series_info')).length;
    expect(await api.catalog.savedSeriesDetails('201')).toBeNull();
    expect(asked()).toBe(0);
    const details = await api.catalog.seriesDetails('201');
    expect(await api.catalog.savedSeriesDetails('201')).toEqual(details);
    expect(asked()).toBe(1);
  });

  it('search finds programmes of the full guide on the channels that show them, on now first (issue #119)', async () => {
    const { api, panel, storages } = setup();
    await api.auth.login(login);
    await libraryReady(api);
    // The guide is read in the background: the first search may come before it.
    const search = async (text: string) => {
      for (let attempt = 0; attempt < 200; attempt++) {
        const found = await api.catalog.searchProgrammes!(text);
        if (found.length) return found;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      return [];
    };
    const found = await search('NEWS');
    // Ended, two days away and on an unknown channel: left out. Guide ids match the channel list in any case.
    expect(found.map((m) => [m.channel.name, m.programme.title])).toEqual([
      ['News', 'Evening News'],
      ['News', 'Late News'],
    ]);
    expect(found[0]!.channel).toMatchObject({ id: '1', epgChannelId: 'news' });
    expect(Date.parse(found[0]!.programme.start)).toBe((panel.nowSeconds - 30 * 60) * 1000);
    expect(await api.catalog.searchProgrammes!('late', { limit: 1 })).toHaveLength(1);
    expect(await api.catalog.searchProgrammes!('   ')).toEqual([]);
    expect(panel.calls.filter((url) => url.includes('xmltv.php'))).toHaveLength(1);

    if (useDatabase) {
      // Saved: after a restart, offline, search still finds them.
      panel.offline();
      const restarted = setup(panel, storages);
      expect((await restarted.api.catalog.searchProgrammes!('evening')).map((m) => m.programme.title)).toEqual(['Evening News']);
    }
  });

  it('fills the guide from the full TV guide where the short EPG runs out (issue #229)', async () => {
    const { api, panel } = setup();
    await api.auth.login(login);
    await libraryReady(api);
    const later = new Date(panel.nowSeconds * 1000 + 2 * 3600_000).toISOString();
    // The full guide is downloaded in the background: the first pages may come before it.
    let titles: string[][] = [];
    for (let attempt = 0; attempt < 200; attempt++) {
      titles = (await api.epg.grid({ from: later, hours: 3 })).channels.map((row) => row.programmes.map((p) => p.title));
      if (titles[0]!.length) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    // News has a guide id; the others have none (or none the guide knows).
    expect(titles).toEqual([['Night Talk'], [], []]);
    // Where the short EPG reaches, it wins: the guide's copy of the same programme is not added twice.
    const now = await api.epg.grid({ hours: 3, limit: 1 });
    expect(now.channels[0]!.programmes.map((p) => p.title)).toEqual(['Evening News', 'Late News', 'Night Talk']);
    expect(panel.calls.filter((url) => url.includes('xmltv.php'))).toHaveLength(1);
  });

  it('returns direct provider URLs for playback', async () => {
    const { api } = setup();
    await api.auth.login(login);
    expect(await api.playback.get('live', '1')).toEqual({
      url: 'http://panel.test:8080/live/demo/demo/1.m3u8',
      container: 'm3u8',
      isLive: true,
      alternateUrls: [],
      deliveryMode: 'direct',
    });
    await expect(api.catalog.movie('999')).rejects.toMatchObject({ status: 404 });
  });
});

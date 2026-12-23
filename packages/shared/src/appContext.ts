import type { ApiClient } from './api/apiClient';
import type { AppConfig } from './config/appConfig';
import { createDirectApiClient } from './direct/directApiClient';
import type { ListReader } from './direct/xtream';
import type { SqlDatabase } from './direct/sqlLibrary';
import type { NameRow } from './direct/nameRow';
import { withKidsFilter } from './profiles/kidsFilter';
import { languageCategoryIds } from './profiles/contentLanguages';
import { withHiddenCategories } from './profiles/hiddenCategories';
import type { LibrarySection, MediaCategory } from './api/types';
import { createCatalogStore, type CatalogStore } from './stores/catalogStore';
import { createEpgStore, type EpgStore } from './stores/epgStore';
import { createLibraryStore, type LibraryStore } from './stores/libraryStore';
import { createPinStore, type PinStore } from './stores/pinStore';
import { createPlayerStore, type PlayerStore } from './stores/playerStore';
import { createProfilePrefsStore, profileLanguages, type ProfilePrefsStore } from './stores/profilePrefsStore';
import { playbackChoicesOf, versionLanguages } from './playback/playbackChoices';
import { createProgressStore, type ProgressStore } from './stores/progressStore';
import { createWatchlistStore, type WatchlistStore } from './stores/watchlistStore';
import { createNewSeasonsStore, type NewSeasonsStore } from './stores/newSeasonsStore';
import { createHomeGate } from './stores/homeGate';
import { createSessionStore, selectActiveProfile, type SessionStore } from './stores/sessionStore';
import type { KeyValueStorage } from './stores/storage';
import { createUiLanguage, type UiLanguageControl } from './i18n/uiLanguage';
import { i18nStore } from './i18n/i18n';
import { createSubtitleService, type SubtitleService } from './subtitles/openSubtitles';

export interface AppContext {
  config: AppConfig;
  api: ApiClient;
  stores: {
    session: SessionStore;
    catalog: CatalogStore;
    epg: EpgStore;
    library: LibraryStore;
    player: PlayerStore;
    progress: ProgressStore;
    /** "My List" of the active profile (D-055). */
    watchlist: WatchlistStore;
    /** New seasons of the active profile's watched series (DECISIONS.md#d-234). */
    newSeasons: NewSeasonsStore;
    /** Optional parental PIN (D-054). */
    pin: PinStore;
    /** Per-profile preferences on this device, e.g. the language filter (D-063). */
    profilePrefs: ProfilePrefsStore;
  };
  /** The language of the app's own words (D-084): per profile, the device's last choice before one is open. */
  uiLanguage: UiLanguageControl;
  /** Automatic subtitles from OpenSubtitles (D-111). */
  subtitles: SubtitleService;
  /** Re-reads the saved login and profile data, e.g. after restoring a backup (D-056). */
  reload(): Promise<void>;
  /**
   * Re-reads the profiles, their preferences (issue #268), progress and My List after an automatic sync changed them
   * (issue #227), keeping the lists on screen until the new ones are read; the open profile stays unless it was deleted.
   */
  refreshMedia(): Promise<void>;
  /** Tests only: answer every call from `api` instead of the provider (`null` goes back). */
  replaceApi(api: ApiClient | null): void;
}

export interface AppContextOptions {
  config: AppConfig;
  storage: KeyValueStorage;
  fetch?: typeof fetch;
  /**
   * The apps talk to the IPTV provider directly (D-088): `dataStorage` keeps profiles, progress and the grouped
   * library; `userAgent` is sent to the provider; `listReader` reads the provider's lists outside JavaScript (D-115).
   */
  direct: {
    dataStorage: KeyValueStorage;
    userAgent?: string;
    listReader?: ListReader;
    /** SHA-1 of title ids in native code (D-093). */
    hashIds?(texts: string[]): Promise<string[]>;
    /** TV/phone: provider names read outside the JavaScript thread, in the system WebView (issue #228, D-188). */
    parseNames?(names: string[]): Promise<NameRow[]>;
    /** TV/phone: the library in SQLite (D-121). */
    libraryDb?: SqlDatabase;
  };
  /** Tests: a fake instead of the provider (see `testing/fakeBackend.ts`). */
  api?: ApiClient;
  /** The device's preferred languages, for the app's language on a first start (D-084). Default: the browser's. */
  deviceLanguages?: () => readonly string[];
}

type AnyFunction = (...args: never[]) => unknown;

/** An `ApiClient` that sends every call to whatever `current()` returns at the time of the call. */
function delegatingApi(current: () => ApiClient): ApiClient {
  const wrap = (path: string[], shape: object): object =>
    Object.fromEntries(
      Object.entries(shape).map(([key, value]) => [
        key,
        typeof value === 'function'
          ? (...args: never[]) => {
              let target: unknown = current();
              for (const segment of [...path, key]) target = (target as Record<string, unknown>)[segment];
              return (target as AnyFunction)(...args);
            }
          : wrap([...path, key], value as object),
      ]),
    );
  return wrap([], current()) as ApiClient;
}

/** Saved by versions that could go through a server ("My server"); read by none since D-088. */
const RETIRED_CONNECTION_KEY = 'connection';

/** Wires API client and stores together. Each app creates exactly one context at startup. */
export function createAppContext({ config, storage, fetch, direct, api: testApi, deviceLanguages }: AppContextOptions): AppContext {
  const directApi = createDirectApiClient({
    appName: config.appName,
    secureStorage: storage,
    dataStorage: direct.dataStorage,
    fetch,
    userAgent: direct.userAgent,
    listReader: direct.listReader,
    hashIds: direct.hashIds,
    parseNames: direct.parseNames,
    libraryDb: direct.libraryDb,
  });
  let replacement: ApiClient | null = testApi ?? null;
  const providerApi = delegatingApi(() => replacement ?? directApi);
  void Promise.resolve(storage.removeItem(RETIRED_CONNECTION_KEY)).catch(() => undefined);

  // Kids profiles only see kids categories (D-053); `session` is initialized below, before any request.
  // Per-profile preferences on this device: the language filter (D-063) and a Kids profile's categories (D-053).
  const profilePrefs = createProfilePrefsStore(direct.dataStorage);
  void profilePrefs.getState().load();
  const activePrefs = () => {
    const profileId = session.getState().activeProfileId;
    return profileId ? profilePrefs.getState().prefs[profileId] : undefined;
  };
  const kids = withKidsFilter(
    providerApi,
    () => selectActiveProfile(session.getState())?.isKids === true,
    (section) => activePrefs()?.kidsCategories?.[section] ?? null,
  );
  // One or more languages (D-063), sent as a comma-separated list: `ENG,GER`.
  const activeLanguage = () => profileLanguages(activePrefs()).join(',') || null;
  // The filter's category hint (D-063): which categories let titles without a language of their own through.
  const categoryNames = new Map<LibrarySection, Promise<MediaCategory[]>>();
  const categoriesOf = (section: LibrarySection) => {
    let list = categoryNames.get(section);
    if (!list) {
      list = providerApi.catalog.categories(section);
      list.catch(() => categoryNames.delete(section));
      categoryNames.set(section, list);
    }
    return list;
  };
  // Categories the profile hid from browsing (D-110); search still sees them.
  const browsing = withHiddenCategories(kids.api, (section) => activePrefs()?.hiddenCategories?.[section] ?? []);
  const listLibrary: ApiClient['library']['list'] = async (section, query = {}, signal) => {
    const language = query.language !== undefined ? query.language : activeLanguage();
    if (!language || query.languageCategoryIds) return browsing.library.list(section, { ...query, language }, signal);
    const categories = await categoriesOf(section).catch(() => []);
    const languageCategories = languageCategoryIds(categories, language.split(','));
    return browsing.library.list(section, { ...query, language, languageCategoryIds: languageCategories }, signal);
  };
  // Home's first rows are on screen: what can wait for them starts (DECISIONS.md#d-261).
  const home = createHomeGate();
  const api: ApiClient = {
    ...browsing,
    library: {
      ...browsing.library,
      list: (section, query, signal) => listLibrary(section, query, signal).finally(home.shown),
    },
  };

  const session = createSessionStore({ api, storage });
  const catalog = createCatalogStore({ api });
  const epg = createEpgStore({ api });
  const library = createLibraryStore({ api });
  const player = createPlayerStore({ api });
  const progress = createProgressStore({ api });
  // My List's quality tags and better-copy popup go by the profile's languages (DECISIONS.md#d-235).
  const watchlist = createWatchlistStore({
    api,
    languageScope: async (section) => {
      const languages = profileLanguages(activePrefs());
      if (languages.length === 0) return null;
      const categories = await categoriesOf(section).catch(() => []);
      return { languages, categoryIds: new Set(languageCategoryIds(categories, languages)) };
    },
  });
  const newSeasons = createNewSeasonsStore({ api, progress, profilePrefs, afterHome: home.wait });
  const pin = createPinStore({ session, storage });
  const uiLanguage = createUiLanguage({ storage: direct.dataStorage, session, profilePrefs, deviceLanguages });
  void uiLanguage.load();
  const subtitles = createSubtitleService({
    secureStorage: storage,
    dataStorage: direct.dataStorage,
    fetch,
    userAgent: `${config.appName} v1`,
  });
  void subtitles.settings.getState().load();

  // Another language, other Kids categories or other hidden categories (a new choice, or another profile's) mean other
  // titles: drop cached lists.
  const filters = () => JSON.stringify([activeLanguage(), activePrefs()?.kidsCategories ?? null, activePrefs()?.hiddenCategories ?? null]);
  let current = filters();
  const filtersChanged = () => {
    const next = filters();
    if (next === current) return;
    current = next;
    catalog.getState().reset();
    epg.getState().reset();
    library.getState().reset();
  };
  profilePrefs.subscribe(filtersChanged);
  session.subscribe(filtersChanged);

  // The open profile's version choice picks the version titles start with (D-087).
  const followVersion = () => {
    const version = playbackChoicesOf(activePrefs()).version ?? null;
    if (library.getState().preferredVersion !== version) library.getState().setPreferredVersion(version);
  };
  followVersion();
  profilePrefs.subscribe(followVersion);
  session.subscribe(followVersion);

  // The profile's languages, then the app's, pick the best of equally good versions (D-087).
  const followLanguages = () => {
    const profile = profileLanguages(activePrefs());
    const languages = versionLanguages(profile, i18nStore.getState().language);
    if (languages.join(',') !== library.getState().versionLanguages.join(',')) library.getState().setVersionLanguages(languages);
    // A title starts with its best version in one of the profile's languages (D-087).
    if (profile.join(',') !== library.getState().profileLanguages.join(',')) library.getState().setProfileLanguages(profile);
  };
  followLanguages();
  profilePrefs.subscribe(followLanguages);
  session.subscribe(followLanguages);
  i18nStore.subscribe(followLanguages);

  // Other languages for the same profile: My List's tags and upgrades read again (DECISIONS.md#d-235).
  let listLanguages = `${session.getState().activeProfileId}|${profileLanguages(activePrefs()).join(',')}`;
  const recheckListLanguages = () => {
    const profileId = session.getState().activeProfileId;
    const next = `${profileId}|${profileLanguages(activePrefs()).join(',')}`;
    if (next === listLanguages) return;
    const sameProfile = listLanguages.startsWith(`${profileId}|`);
    listLanguages = next;
    if (sameProfile) void watchlist.getState().recheckQuality();
  };
  profilePrefs.subscribe(recheckListLanguages);
  session.subscribe(recheckListLanguages);

  // Account-scoped caches must not leak into the next login.
  session.subscribe((state, previous) => {
    const accountChanged = Boolean(previous.account?.id) && state.account?.id !== previous.account?.id;
    // Switching between a Kids and a regular profile changes what may be shown: drop everything cached.
    const kidsChanged = (selectActiveProfile(state)?.isKids === true) !== (selectActiveProfile(previous)?.isKids === true);
    if (accountChanged) {
      kids.reset();
      categoryNames.clear();
    }
    if (accountChanged || kidsChanged) {
      catalog.getState().reset();
      epg.getState().reset();
      library.getState().reset();
      player.getState().close();
    }
    // Progress belongs to a profile: reload whenever the active profile changes.
    if (state.activeProfileId !== previous.activeProfileId) {
      progress.getState().reset();
      watchlist.getState().reset();
      newSeasons.getState().reset();
      home.reset();
      if (state.activeProfileId) {
        void progress.getState().load(state.activeProfileId);
        void watchlist.getState().load(state.activeProfileId);
        void newSeasons.getState().check(state.activeProfileId);
      }
    }
  });

  const reload = async () => {
    directApi.reloadCredentials();
    kids.reset();
    categoryNames.clear();
    catalog.getState().reset();
    epg.getState().reset();
    library.getState().reset();
    player.getState().close();
    progress.getState().reset();
    watchlist.getState().reset();
    newSeasons.getState().reset();
    home.reset();
    // Pairing and backups write preferences and subtitle settings too (D-060).
    await Promise.all([profilePrefs.getState().load(), subtitles.settings.getState().load(), pin.getState().refresh()]);
    await session.getState().restore({ keepProfile: true });
    // restore() keeps the same profile id when nothing changed, so the subscription above may not load it.
    const profileId = session.getState().activeProfileId;
    if (profileId) {
      void progress.getState().load(profileId);
      void watchlist.getState().load(profileId);
      void newSeasons.getState().check(profileId);
    }
  };

  const refreshMedia = async () => {
    // An automatic sync also brings the profiles' preferences (issue #268) and the parental PIN (DECISIONS.md#d-229).
    await Promise.all([session.getState().refreshProfiles(), profilePrefs.getState().load(), pin.getState().refresh()]);
    const profileId = session.getState().activeProfileId;
    if (profileId)
      await Promise.all([
        progress.getState().load(profileId, { force: true, quiet: true }),
        watchlist.getState().load(profileId, { force: true, quiet: true }),
      ]);
  };

  return {
    config,
    api,
    reload,
    refreshMedia,
    replaceApi: (next) => {
      replacement = next;
    },
    uiLanguage,
    subtitles,
    stores: { session, catalog, epg, library, player, progress, watchlist, newSeasons, pin, profilePrefs },
  };
}

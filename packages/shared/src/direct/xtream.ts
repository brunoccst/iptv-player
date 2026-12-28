import { ApiError } from '../api/errors';
import { youtubeId } from './youtube';
import type {
  Episode,
  EpgListing,
  LiveChannel,
  MediaCategory,
  MediaKind,
  MovieDetails,
  MovieSummary,
  PlaybackKind,
  Season,
  SeriesDetails,
  SeriesSummary,
} from '../api/types';
import { appLog } from '../utils/logger';
import { decodeMaybeBase64 } from './base64Text';
import { NotAJsonArray, readJsonArray } from './jsonStream';
import { bool, int, isObject, items, num, prop, str, strList, unixTime, type Json } from './looseJson';
import { t } from '../i18n/i18n';
import { createXmltvReader, type GuideProgramme } from './xmltv';
import { timeshiftMinutes, timeshiftStart, type CatchupWindow } from '../playback/catchup';

/** The provider's Xtream Codes API (D-011, D-088), turned into the app's types (`api/types.ts`). */
export interface XtreamCredentials {
  /** Normalized with `normalizeServerUrl`: scheme + host + path, trailing slash. */
  serverUrl: string;
  username: string;
  password: string;
}

export interface XtreamAccountInfo {
  status: string;
  expiresAt: string | null;
  maxConnections: number | null;
  allowedOutputFormats: string[];
  /** Stream server announced in `server_info` (often differs from the portal address), e.g. `http://1.2.3.4:8080/`. */
  streamBaseUrl?: string | null;
  /** The panel's time zone (`server_info.timezone`), which timeshift addresses are written in (issue #226). */
  timezone?: string | null;
}

/**
 * Reads a list reply outside JavaScript (TV/phone: native code, D-115): the download, turning bytes into text and
 * finding the entries happen on another thread; JavaScript only parses batches of whole entries.
 */
export interface ListReader {
  /**
   * Sends the request; resolves once the status is known. Rejects with `code` "ERR_LIST_TIMEOUT" or another code.
   * `guide`: the reply is an XMLTV guide; batches hold whole programmes that overlap [from, to) (issue #119), then `end`.
   */
  open(
    url: string,
    headers: Record<string, string>,
    timeoutMs: number,
    batchChars: number,
    guide?: { from: number; to: number },
    save?: ListSave,
  ): Promise<{ id: number; status: number }>;
  /**
   * True when `open` takes `save` (D-135): native code reads each movie or series entry itself and writes it straight
   * into the library database's items table, so the list never comes to JavaScript.
   */
  saves?: boolean;
  /**
   * The next piece: `batch` (entries joined by commas, no brackets), then one of `end`, `whole` (not an array: the
   * whole text), `incomplete` (stopped before its "]") or `error`.
   */
  next(id: number): Promise<ListPiece>;
  /** Stops the download and frees it; also after the last piece. */
  close(id: number): void;
}

/**
 * A list native code saved (D-135): how many entries, how many with a TMDB id, and a fingerprint of what was saved
 * (D-135; null when the native code is older).
 */
export interface SavedList {
  saved: number;
  tmdb: number;
  fingerprint: string | null;
  /** Set when a `base` was given and only the new and changed entries were saved (D-262). */
  paired?: boolean;
}

/** Where native code saves a list (D-135): a library items table (`sqlLibrary`'s `${table}_r` columns). */
export interface ListSave {
  kind: 'movie' | 'series';
  table: string;
  /** The last library's table: entries it holds unchanged are only paired with it, not saved again (D-262). */
  base?: string;
}

export type ListPiece =
  | { kind: 'batch'; text: string }
  /** With `save`: how many entries were saved, and how many of them have a TMDB id. */
  | {
      kind: 'end';
      chars: number;
      saved?: number;
      tmdb?: number;
      fingerprint?: string;
      /** With `base`: how many of `saved` were unchanged and only paired (D-262). */
      kept?: number;
      /** Where a saved list's time went (DECISIONS.md#d-259). */
      readMs?: number;
      parseMs?: number;
      writeMs?: number;
      /** Cutting the text into batches, and waiting for the saving thread to take them (D-264). */
      splitMs?: number;
      handMs?: number;
      /** Reading the last library's items, and hashing each entry (D-264). */
      oldMs?: number;
      hashMs?: number;
    }
  | { kind: 'whole'; text: string; chars: number }
  | { kind: 'incomplete'; text: string; chars: number }
  | { kind: 'error'; message: string };

/** Characters per batch handed over by a `ListReader`: a few hundred ms of parsing on a TV at most. */
const LIST_BATCH_CHARS = 500_000;

export interface XtreamClientOptions {
  fetch?: typeof fetch;
  /** Reads lists (movies, series, channels) outside JavaScript when given (D-115). */
  listReader?: ListReader;
  /** Sent on every provider request; many panels only answer player-like agents. */
  userAgent?: string;
  timeoutMs?: number;
}

const KNOWN_ENDPOINT_FILES = ['player_api.php', 'get.php', 'xmltv.php', 'panel_api.php'];

export function normalizeServerUrl(serverUrl: string): string {
  let text = serverUrl.trim();
  if (!text) throw new ApiError(400, 'validation_failed', t('Server URL is required.'));
  if (!text.includes('://')) text = `http://${text}`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new ApiError(400, 'validation_failed', t('Server URL must be an http(s) address.'));
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new ApiError(400, 'validation_failed', t('Server URL must be an http(s) address.'));
  let path = url.pathname.replace(/\/+$/, '');
  const last = path.slice(path.lastIndexOf('/') + 1);
  if (KNOWN_ENDPOINT_FILES.includes(last.toLowerCase())) path = path.slice(0, path.lastIndexOf('/'));
  return `${url.protocol}//${url.host}${path}/`;
}

const unavailable = (message: string, reply: string | null = null) => new ApiError(502, 'provider_unavailable', message, reply);
/** No answer at all (no network, timeout, dropped connection): status 0, unlike a provider that answers badly (502). */
const unreachable = (message: string) => new ApiError(0, 'provider_unavailable', message);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const PAGE_TEXT_MAX = 300;

/**
 * The words of a page the provider sent instead of data (DECISIONS.md#d-230), e.g. "Error. Page cannot be displayed.
 * Please contact your service provider for more details.": without tags, scripts and styles, at most 300 characters.
 * Null when it is not a page (HTML) or says nothing.
 */
export function pageText(text: string): string | null {
  if (!/<\/?[a-z!][^>]*>/i.test(text)) return null;
  const words = text
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, name: string) => {
      if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? entity;
      const code = name[1]?.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : entity;
    })
    .replace(/\s+/g, ' ')
    .trim();
  if (!words) return null;
  return words.length > PAGE_TEXT_MAX ? `${words.slice(0, PAGE_TEXT_MAX - 1)}…` : words;
}

export function createXtreamClient(credentials: XtreamCredentials, options: XtreamClientOptions = {}) {
  const timeoutMs = options.timeoutMs ?? 30_000;

  const host = () => {
    try {
      return new URL(credentials.serverUrl).host;
    } catch {
      return 'the provider';
    }
  };
  // The log never shows the provider's address or the account (D-039).
  const server = host() === 'the provider' ? null : host();
  appLog.hide(credentials.serverUrl, server, server?.replace(/:\d+$/, ''), credentials.username, credentials.password);

  const buildUrl = (file: string, query: Record<string, string>) => {
    const all = { username: credentials.username, password: credentials.password, ...query };
    const search = Object.entries(all)
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
      .join('&');
    return `${credentials.serverUrl}${file}?${search}`;
  };

  const headers = () => ({ Accept: 'application/json', ...(options.userAgent ? { 'User-Agent': options.userAgent } : {}) });

  const connectFailure = (operation: string, timedOut: boolean, error: unknown) => {
    const failure = timedOut
      ? unreachable(t('No answer from {host} after {seconds} s.', { host: host(), seconds: Math.round(timeoutMs / 1000) }))
      : unreachable(
          t('Could not connect to {host} ({error}).', {
            host: host(),
            error: error instanceof Error ? error.message : t('network error'),
          }),
        );
    appLog.error('provider', `${operation}: ${failure.message}`);
    return failure;
  };

  const checkStatus = (status: number, operation: string, started: number) => {
    if (status === 401 || status === 403) throw new ApiError(502, 'provider_credentials_rejected', 'Provider rejected the credentials.');
    if (status < 200 || status > 299) {
      appLog.error('provider', `${operation}: HTTP ${status} from ${host()} after ${Date.now() - started} ms`);
      throw unavailable(`${host()} answered HTTP ${status} for '${operation}'.`);
    }
  };

  /** Sends the request and checks the status; the caller reads the body. */
  const request = async (
    action: string | null,
    parameters: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<{ response: Response; operation: string; started: number }> => {
    const fetchImpl = options.fetch ?? globalThis.fetch;
    const operation = action ?? 'login';
    const started = Date.now();
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort);
    let response: Response;
    try {
      const url = buildUrl('player_api.php', action ? { action, ...parameters } : parameters);
      response = await fetchImpl(url, { headers: headers(), signal: controller.signal });
    } catch (error) {
      if (signal?.aborted) throw new ApiError(0, 'aborted', 'Request was cancelled.');
      throw connectFailure(operation, timedOut, error);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
    checkStatus(response.status, operation, started);
    return { response, operation, started };
  };

  const notJson = (operation: string, text: string) => {
    const reply = pageText(text);
    const preview = reply ? reply.slice(0, 120) : text.replace(/\s+/g, ' ').trim().slice(0, 60);
    return unavailable(`${host()} sent a reply that is not JSON for '${operation}'${preview ? `: "${preview}"` : ' (empty)'}.`, reply);
  };

  const getJson = async (action: string | null, parameters: Record<string, string> = {}, signal?: AbortSignal): Promise<Json> => {
    const { response, operation, started } = await request(action, parameters, signal);
    // Read as text: some panels send a byte-order mark or padding that JSON.parse rejects.
    const text = await response.text().catch(() => '');
    appLog.info('provider', `${operation}: HTTP ${response.status}, ${text.length} chars in ${Date.now() - started} ms`);
    try {
      return JSON.parse(text.replace(/^\uFEFF/, '').trim()) as Json;
    } catch {
      throw notJson(operation, text);
    }
  };

  /**
   * A list (movies, series, channels), read one entry at a time as it arrives (D-115): the whole reply as one text
   * (100+ MB for a big catalog) ran TVs out of memory. `pick` keeps what the app needs from an entry (null = skip).
   */
  const getList = async <T>(
    action: string,
    parameters: Record<string, string>,
    pick: (item: Json) => T | null,
    signal?: AbortSignal,
  ): Promise<T[]> => {
    if (options.listReader) return readNatively(options.listReader, action, parameters, pick, signal);
    const { response, operation, started } = await request(action, parameters, signal);
    const body = response.body as ReadableStream<Uint8Array> | null;
    if (!body || typeof body.getReader !== 'function') {
      // No stream (some test fetches): the whole reply at once.
      const text = await response.text().catch(() => '');
      appLog.info('provider', `${operation}: HTTP ${response.status}, ${text.length} chars in ${Date.now() - started} ms`);
      let root: Json;
      try {
        root = JSON.parse(text.replace(/^\uFEFF/, '').trim()) as Json;
      } catch {
        throw notJson(operation, text);
      }
      return items(root).flatMap((item) => pick(item) ?? []);
    }
    try {
      const { items: list, chars } = await readJsonArray(body, pick, (root) => items(root).flatMap((item) => pick(item) ?? []));
      appLog.info(
        'provider',
        `${operation}: HTTP ${response.status}, ${chars} chars, ${list.length} entries in ${Date.now() - started} ms`,
      );
      return list;
    } catch (error) {
      if (error instanceof NotAJsonArray) throw notJson(operation, error.preview);
      if (signal?.aborted) throw new ApiError(0, 'aborted', 'Request was cancelled.');
      appLog.error('provider', `${operation}: reading the list failed: ${error instanceof Error ? error.message : String(error)}`);
      throw unreachable(t('Could not connect to {host} ({error}).', { host: host(), error: t('network error') }));
    }
  };

  /** `getList` with a `ListReader` (D-115): the same results and messages, the reading done outside JavaScript. */
  const readNatively = async <T>(
    reader: ListReader,
    action: string,
    parameters: Record<string, string>,
    pick: (item: Json) => T | null,
    signal?: AbortSignal,
  ): Promise<T[]> => {
    const operation = action;
    const started = Date.now();
    const aborted = () => new ApiError(0, 'aborted', 'Request was cancelled.');
    if (signal?.aborted) throw aborted();
    let id: number;
    let status: number;
    try {
      ({ id, status } = await reader.open(buildUrl('player_api.php', { action, ...parameters }), headers(), timeoutMs, LIST_BATCH_CHARS));
    } catch (error) {
      throw connectFailure(operation, (error as { code?: string } | null)?.code === 'ERR_LIST_TIMEOUT', error);
    }
    const onAbort = () => reader.close(id);
    signal?.addEventListener('abort', onAbort);
    try {
      checkStatus(status, operation, started);
      const list: T[] = [];
      const keep = (values: Json) => {
        for (const item of items(values)) {
          const kept = pick(item);
          if (kept !== null) list.push(kept);
        }
      };
      for (;;) {
        const piece = await reader.next(id);
        if (signal?.aborted) throw aborted();
        if (piece.kind === 'batch') {
          let values: Json;
          try {
            values = JSON.parse(`[${piece.text}]`) as Json;
          } catch {
            throw notJson(operation, piece.text);
          }
          keep(values);
          continue;
        }
        if (piece.kind === 'error') {
          appLog.error('provider', `${operation}: reading the list failed: ${piece.message}`);
          throw unreachable(t('Could not connect to {host} ({error}).', { host: host(), error: t('network error') }));
        }
        if (piece.kind === 'incomplete') throw notJson(operation, piece.text);
        if (piece.kind === 'whole') {
          const text = piece.text.trim();
          // An empty reply is an empty list, as before.
          if (text) {
            try {
              keep(JSON.parse(text) as Json);
            } catch {
              throw notJson(operation, text);
            }
          }
        }
        appLog.info('provider', `${operation}: HTTP ${status}, ${piece.chars} chars, ${list.length} entries in ${Date.now() - started} ms`);
        return list;
      }
    } finally {
      signal?.removeEventListener('abort', onAbort);
      reader.close(id);
    }
  };

  /**
   * A movie or series list saved into the library database by native code (D-135): the same messages as `getList`.
   * Resolves with how many entries were saved and how many have a TMDB id.
   */
  const saveNatively = async (reader: ListReader, action: string, save: ListSave, signal?: AbortSignal): Promise<SavedList> => {
    const operation = action;
    const started = Date.now();
    const aborted = () => new ApiError(0, 'aborted', 'Request was cancelled.');
    if (signal?.aborted) throw aborted();
    let id: number;
    let status: number;
    try {
      ({ id, status } = await reader.open(buildUrl('player_api.php', { action }), headers(), timeoutMs, LIST_BATCH_CHARS, undefined, save));
    } catch (error) {
      throw connectFailure(operation, (error as { code?: string } | null)?.code === 'ERR_LIST_TIMEOUT', error);
    }
    const onAbort = () => reader.close(id);
    signal?.addEventListener('abort', onAbort);
    try {
      checkStatus(status, operation, started);
      const piece = await reader.next(id);
      if (signal?.aborted) throw aborted();
      if (piece.kind === 'error') {
        appLog.error('provider', `${operation}: reading the list failed: ${piece.message}`);
        throw unreachable(t('Could not connect to {host} ({error}).', { host: host(), error: t('network error') }));
      }
      if (piece.kind === 'incomplete' || piece.kind === 'batch') throw notJson(operation, piece.text);
      let saved = 0;
      let tmdb = 0;
      let fingerprint: string | null = null;
      let kept: number | undefined;
      if (piece.kind === 'whole') {
        // Not an array (an empty reply is an empty list): nothing to save, as `getList` finds no entries in it.
        const text = piece.text.trim();
        if (text) {
          try {
            JSON.parse(text);
          } catch {
            throw notJson(operation, text);
          }
        }
      } else {
        saved = piece.saved ?? 0;
        tmdb = piece.tmdb ?? 0;
        fingerprint = piece.fingerprint ?? null;
        kept = piece.kept;
        if (piece.readMs !== undefined) {
          // Two threads (D-264): each one's times add up on their own, and they overlap.
          const spent = (parts: [string, number | undefined][]) =>
            parts.flatMap(([label, ms]) => (ms === undefined ? [] : [`${label} ${ms} ms`])).join(', ');
          appLog.info(
            'provider',
            `${operation}: ${spent([
              ['waiting for the provider', piece.readMs],
              ['splitting', piece.splitMs],
              ['waiting for the saver', piece.handMs],
              ['reading the saved list', piece.oldMs],
              ['parsing', piece.parseMs],
              ['hashing', piece.hashMs],
              ['writing', piece.writeMs],
            ])}`,
          );
        }
      }
      appLog.info(
        'provider',
        `${operation}: HTTP ${status}, ${piece.chars} chars, ${saved} entries saved in ${Date.now() - started} ms${kept === undefined ? '' : `, ${kept} unchanged`}`,
      );
      return { saved, tmdb, fingerprint, ...(kept !== undefined && { paired: true }) };
    } finally {
      signal?.removeEventListener('abort', onAbort);
      reader.close(id);
    }
  };

  const categoryFilter = (categoryId?: string | null): Record<string, string> => (categoryId?.trim() ? { category_id: categoryId } : {});

  const readMovieSummary = (item: Json): MovieSummary => ({
    id: str(item, 'stream_id')!,
    name: str(item, 'name') ?? '',
    categoryId: str(item, 'category_id'),
    posterUrl: str(item, 'stream_icon'),
    rating: num(item, 'rating'),
    addedAt: unixTime(item, 'added'),
    containerExtension: str(item, 'container_extension'),
    // Some panels send the TMDB id in their lists; used to merge translated titles (D-133).
    tmdbId: str(item, 'tmdb') ?? str(item, 'tmdb_id'),
  });

  const readSeriesSummary = (item: Json, seriesId: string): SeriesSummary => ({
    id: seriesId,
    name: str(item, 'name') ?? '',
    categoryId: str(item, 'category_id'),
    posterUrl: str(item, 'cover'),
    rating: num(item, 'rating'),
    plot: str(item, 'plot'),
    genre: str(item, 'genre'),
    releaseDate: str(item, 'releaseDate') ?? str(item, 'release_date'),
    lastModifiedAt: unixTime(item, 'last_modified'),
    tmdbId: str(item, 'tmdb') ?? str(item, 'tmdb_id'),
  });

  /** `episodes` is `{"1": [...]}` or `[[...], [...]]` depending on the panel. */
  const readEpisodes = (episodes: Json): Map<number, Episode[]> => {
    const groups = isObject(episodes) ? Object.values(episodes) : items(episodes);
    const bySeason = new Map<number, Episode[]>();
    for (const item of groups.flatMap(items)) {
      const id = str(item, 'id');
      const season = int(item, 'season');
      if (id === null || season === null) continue;
      const info = isObject(prop(item, 'info')) ? prop(item, 'info') : undefined;
      const episode: Episode = {
        id,
        seasonNumber: season,
        episodeNumber: int(item, 'episode_num'),
        title: str(item, 'title') ?? '',
        plot: str(info, 'plot'),
        durationSeconds: int(info, 'duration_secs'),
        stillUrl: str(info, 'movie_image'),
        containerExtension: str(item, 'container_extension'),
      };
      const list = bySeason.get(season);
      if (list) list.push(episode);
      else bySeason.set(season, [episode]);
    }
    for (const list of bySeason.values()) list.sort((a, b) => (a.episodeNumber ?? Infinity) - (b.episodeNumber ?? Infinity));
    return bySeason;
  };

  return {
    credentials,

    async validate(signal?: AbortSignal): Promise<XtreamAccountInfo> {
      const root = await getJson(null, {}, signal);
      const userInfo = prop(root, 'user_info');
      const serverInfo = prop(root, 'server_info');
      if (!isObject(userInfo) || !bool(userInfo, 'auth'))
        throw new ApiError(401, 'invalid_provider_credentials', t('Invalid username or password.'));
      const status = str(userInfo, 'status') ?? 'Unknown';
      if (status.toLowerCase() !== 'active')
        throw new ApiError(401, 'invalid_provider_credentials', t("Provider account status is '{status}'.", { status }));
      const info: XtreamAccountInfo = {
        status,
        expiresAt: unixTime(userInfo, 'exp_date'),
        maxConnections: int(userInfo, 'max_connections'),
        allowedOutputFormats: strList(userInfo, 'allowed_output_formats'),
        streamBaseUrl: streamBase(serverInfo),
        timezone: str(serverInfo, 'timezone'),
      };
      appLog.info(
        'provider',
        `account ${status}, connections ${int(userInfo, 'active_cons') ?? '?'}/${info.maxConnections ?? '?'}, formats [${info.allowedOutputFormats.join(', ')}], ` +
          `portal ${host()}, stream server ${info.streamBaseUrl ?? 'not announced'}`,
      );
      return info;
    },

    /** Streams in use (`active_cons`) and allowed (`max_connections`) right now (issue #242); null when not reported. */
    async connections(signal?: AbortSignal): Promise<{ active: number | null; max: number | null }> {
      const userInfo = prop(await getJson(null, {}, signal), 'user_info');
      return isObject(userInfo)
        ? { active: int(userInfo, 'active_cons'), max: int(userInfo, 'max_connections') }
        : { active: null, max: null };
    },

    async categories(kind: MediaKind, signal?: AbortSignal): Promise<MediaCategory[]> {
      const action = { live: 'get_live_categories', movie: 'get_vod_categories', series: 'get_series_categories' }[kind];
      return items(await getJson(action, {}, signal))
        .filter((item) => str(item, 'category_id') !== null)
        .map((item) => ({ id: str(item, 'category_id')!, name: str(item, 'category_name') ?? str(item, 'category_id')!, kind }));
    },

    async liveChannels(categoryId?: string | null, signal?: AbortSignal): Promise<LiveChannel[]> {
      return getList(
        'get_live_streams',
        categoryFilter(categoryId),
        (item): LiveChannel | null =>
          str(item, 'stream_id') === null
            ? null
            : {
                id: str(item, 'stream_id')!,
                name: str(item, 'name') ?? '',
                categoryId: str(item, 'category_id'),
                number: int(item, 'num'),
                logoUrl: str(item, 'stream_icon'),
                epgChannelId: str(item, 'epg_channel_id'),
                hasCatchup: bool(item, 'tv_archive'),
                catchupDays: bool(item, 'tv_archive') ? int(item, 'tv_archive_duration') || null : null,
              },
        signal,
      );
    },

    async movies(categoryId?: string | null, signal?: AbortSignal): Promise<MovieSummary[]> {
      return getList(
        'get_vod_streams',
        categoryFilter(categoryId),
        (item) => (str(item, 'stream_id') === null ? null : readMovieSummary(item)),
        signal,
      );
    },

    async movie(movieId: string, signal?: AbortSignal): Promise<MovieDetails | null> {
      const root = await getJson('get_vod_info', { vod_id: movieId }, signal);
      const movieData = prop(root, 'movie_data');
      if (str(movieData, 'stream_id') === null) return null;
      // `info` is an object on success but `[]` on some panels when empty.
      const info = isObject(prop(root, 'info')) ? prop(root, 'info') : undefined;
      return {
        summary: {
          ...readMovieSummary(movieData),
          posterUrl: str(info, 'movie_image') ?? str(info, 'cover_big'),
          rating: num(info, 'rating'),
        },
        plot: str(info, 'plot') ?? str(info, 'description'),
        genre: str(info, 'genre'),
        cast: str(info, 'cast') ?? str(info, 'actors'),
        director: str(info, 'director'),
        releaseDate: str(info, 'releasedate') ?? str(info, 'release_date'),
        durationSeconds: int(info, 'duration_secs'),
        backdropUrls: strList(info, 'backdrop_path'),
        trailerYoutubeId: youtubeId(str(info, 'youtube_trailer')),
        tmdbId: str(info, 'tmdb_id'),
      };
    },

    /** True when `saveList` can save lists straight into the library database (native code, D-135). */
    savesLists: !!options.listReader?.saves,

    /**
     * The whole movie or series list saved by native code into `table` (a library items table, D-135), never coming
     * to JavaScript; only when `savesLists`.
     */
    async saveList(kind: ListSave['kind'], table: string, base?: string, signal?: AbortSignal): Promise<SavedList> {
      if (!options.listReader?.saves) throw new Error('Lists cannot be saved here.');
      return saveNatively(
        options.listReader,
        kind === 'movie' ? 'get_vod_streams' : 'get_series',
        { kind, table, ...(base && { base }) },
        signal,
      );
    },

    async series(categoryId?: string | null, signal?: AbortSignal): Promise<SeriesSummary[]> {
      return getList(
        'get_series',
        categoryFilter(categoryId),
        (item) => {
          const seriesId = str(item, 'series_id');
          return seriesId === null ? null : readSeriesSummary(item, seriesId);
        },
        signal,
      );
    },

    async seriesDetails(seriesId: string, signal?: AbortSignal): Promise<SeriesDetails | null> {
      const root = await getJson('get_series_info', { series_id: seriesId }, signal);
      const info = prop(root, 'info');
      if (!isObject(info)) return null;
      const episodes = readEpisodes(prop(root, 'episodes'));
      const seasonMeta = new Map<number, Json>();
      for (const season of items(prop(root, 'seasons'))) {
        const number = int(season, 'season_number');
        if (number !== null && !seasonMeta.has(number)) seasonMeta.set(number, season);
      }
      const numbers = [...new Set([...episodes.keys(), ...seasonMeta.keys()])].sort((a, b) => a - b);
      const seasons: Season[] = numbers
        .map((number) => {
          const meta = seasonMeta.get(number);
          return {
            number,
            name: str(meta, 'name') ?? t('Season {number}', { number }),
            coverUrl: str(meta, 'cover_big') ?? str(meta, 'cover'),
            episodes: episodes.get(number) ?? [],
          };
        })
        .filter((season) => season.episodes.length > 0);
      return {
        summary: readSeriesSummary(info, seriesId),
        cast: str(info, 'cast'),
        director: str(info, 'director'),
        backdropUrls: strList(info, 'backdrop_path'),
        trailerYoutubeId: youtubeId(str(info, 'youtube_trailer')),
        seasons,
      };
    },

    async shortEpg(channelId: string, limit: number, signal?: AbortSignal): Promise<EpgListing[]> {
      return epgListings(await getJson('get_short_epg', { stream_id: channelId, limit: String(limit) }, signal));
    },

    /**
     * Every programme the panel keeps for a channel, past ones included (`get_simple_data_table`): what a channel with
     * recordings needs for catch-up, since the short EPG starts at the programme on now (issue #226).
     */
    async channelEpg(channelId: string, signal?: AbortSignal): Promise<EpgListing[]> {
      return epgListings(await getJson('get_simple_data_table', { stream_id: channelId }, signal));
    },

    /**
     * The provider's full TV guide (`xmltv.php`, issue #119): the programmes that overlap `window`, handed over in
     * batches as they arrive (the whole guide can be hundreds of MB). TV/phone: cut natively, only the window reaches
     * JavaScript. Resolves with how many were kept; 0 when the provider has no guide.
     */
    async guide(
      window: { from: number; to: number },
      onBatch: (programmes: GuideProgramme[]) => Promise<void>,
      signal?: AbortSignal,
    ): Promise<number> {
      const operation = 'xmltv';
      const started = Date.now();
      let kept = 0;
      let pending: GuideProgramme[] = [];
      const reader = createXmltvReader(window, (programme) => pending.push(programme));
      const flush = async () => {
        if (!pending.length) return;
        const batch = pending;
        pending = [];
        kept += batch.length;
        await onBatch(batch);
      };
      const url = buildUrl('xmltv.php', {});
      const guideHeaders = { ...headers(), Accept: 'application/xml, text/xml, */*' };
      if (options.listReader) {
        const native = options.listReader;
        let id: number;
        let status: number;
        try {
          ({ id, status } = await native.open(url, guideHeaders, timeoutMs, LIST_BATCH_CHARS, window));
        } catch (error) {
          throw connectFailure(operation, (error as { code?: string } | null)?.code === 'ERR_LIST_TIMEOUT', error);
        }
        const onAbort = () => native.close(id);
        signal?.addEventListener('abort', onAbort);
        try {
          if (status === 404) return 0;
          checkStatus(status, operation, started);
          for (;;) {
            const piece = await native.next(id);
            if (signal?.aborted) throw new ApiError(0, 'aborted', 'Request was cancelled.');
            if (piece.kind === 'batch') {
              reader.feed(piece.text);
              await flush();
              continue;
            }
            if (piece.kind === 'error')
              throw unreachable(t('Could not connect to {host} ({error}).', { host: host(), error: t('network error') }));
            appLog.info(
              'provider',
              `${operation}: HTTP ${status}, ${'chars' in piece ? piece.chars : 0} chars, ${kept} programmes kept in ${Date.now() - started} ms`,
            );
            return kept;
          }
        } finally {
          signal?.removeEventListener('abort', onAbort);
          native.close(id);
        }
      }
      const fetchImpl = options.fetch ?? globalThis.fetch;
      let response: Response;
      try {
        response = await fetchImpl(url, { headers: guideHeaders, signal });
      } catch (error) {
        if (signal?.aborted) throw new ApiError(0, 'aborted', 'Request was cancelled.');
        throw connectFailure(operation, false, error);
      }
      if (response.status === 404) return 0;
      checkStatus(response.status, operation, started);
      const body = response.body?.getReader();
      let chars = 0;
      if (body) {
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await body.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          chars += text.length;
          reader.feed(text);
          if (pending.length >= 2000) await flush();
        }
        reader.feed(decoder.decode());
      } else {
        const text = await response.text();
        chars = text.length;
        reader.feed(text);
      }
      await flush();
      appLog.info(
        'provider',
        `${operation}: HTTP ${response.status}, ${chars} chars, ${kept} programmes kept in ${Date.now() - started} ms`,
      );
      return kept;
    },

    /** Direct provider URL on the portal address; `alternateUrls` holds the same stream on the announced stream server.
     * Live prefers HLS unless the account only allows other formats. `catchup`: the channel's recording of that
     * programme (`timeshift/<user>/<password>/<minutes>/<start>/<id>`, issue #226). */
    playbackUrl(
      kind: PlaybackKind,
      id: string,
      container: string | null | undefined,
      account: XtreamAccountInfo | null,
      catchup?: CatchupWindow | null,
    ) {
      const clean = sanitizeContainer(container);
      const segment = kind === 'episode' ? 'series' : kind;
      const chosen = kind === 'live' ? chooseLiveContainer(clean, account?.allowedOutputFormats ?? []) : (clean ?? 'mp4');
      const login = [credentials.username, credentials.password].map(encodeURIComponent).join('/');
      const shift = kind === 'live' && catchup ? `${timeshiftMinutes(catchup)}/${timeshiftStart(catchup.start, account?.timezone)}/` : null;
      const path = shift
        ? `timeshift/${login}/${shift}${encodeURIComponent(id)}.${chosen}`
        : `${segment}/${login}/${encodeURIComponent(id)}.${chosen}`;
      const stream = account?.streamBaseUrl;
      const alternateUrls = stream && stream !== credentials.serverUrl ? [`${stream}${path}`] : [];
      return { url: `${credentials.serverUrl}${path}`, container: chosen, isLive: kind === 'live', alternateUrls };
    },
  };
}

export type XtreamClient = ReturnType<typeof createXtreamClient>;

/** `server_info` → `protocol://url:port/`; null when the panel does not announce one. */
function streamBase(serverInfo: Json): string | null {
  const url = str(serverInfo, 'url');
  if (!url) return null;
  const protocol = str(serverInfo, 'server_protocol') === 'https' ? 'https' : 'http';
  const port = str(serverInfo, protocol === 'https' ? 'https_port' : 'port');
  const host = url.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return `${protocol}://${host}${port && !host.includes(':') ? `:${port}` : ''}/`;
}

/** `epg_listings` of a short EPG or data table reply; entries without times or title are left out. */
function epgListings(root: Json): EpgListing[] {
  return items(prop(root, 'epg_listings')).flatMap((item) => {
    const start = unixTime(item, 'start_timestamp');
    const end = unixTime(item, 'stop_timestamp');
    const title = decodeMaybeBase64(str(item, 'title'));
    if (!start || !end || end <= start || !title?.trim()) return [];
    return [{ start, end, title, description: decodeMaybeBase64(str(item, 'description')) }];
  });
}

function sanitizeContainer(container: string | null | undefined): string | null {
  const value = container?.trim().replace(/^\.+/, '').toLowerCase();
  return value && value.length <= 8 && /^[a-z0-9]+$/.test(value) ? value : null;
}

function chooseLiveContainer(requested: string | null, allowed: string[]): string {
  const preferred = requested ?? 'm3u8';
  const lower = allowed.map((format) => format.toLowerCase());
  if (lower.length === 0 || lower.includes(preferred)) return preferred;
  return lower.includes('m3u8') ? 'm3u8' : 'ts';
}

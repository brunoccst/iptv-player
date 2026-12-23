/**
 * The data the apps work with. The direct client (`direct/directApiClient.ts`) builds it from the provider's answers
 * (D-088); the whole app reads it through `ApiClient`.
 */

export interface AccountDto {
  expiresAt: null | string;
  id: string;
  maxConnections: null | number;
  providerType: string;
  serverUrl: string;
  status: null | string;
  username: string;
}

export interface EpgChannelRow {
  channel: LiveChannel;
  programmes: EpgListing[];
}

export interface EpgGrid {
  channels: EpgChannelRow[];
  from: string;
  status: EpgStatus;
  to: string;
  totalChannels: number;
  updatedAt: null | string;
}

export interface EpgListing {
  description: null | string;
  end: string;
  start: string;
  title: string;
}

/** A programme of the full TV guide that matched a search, on a channel that shows it (issue #119). */
export interface ProgrammeMatch {
  channel: LiveChannel;
  programme: EpgListing;
}

export type EpgStatus = 'ready' | 'refreshing' | 'unavailable';

export interface Episode {
  containerExtension: null | string;
  durationSeconds: null | number;
  episodeNumber: null | number;
  id: string;
  plot: null | string;
  seasonNumber: number;
  stillUrl: null | string;
  title: string;
}

export interface LibraryPage {
  items: MasterCard[];
  sorts: LibrarySort[];
  total: number;
}

export type LibrarySort = 'added' | 'title' | 'released' | 'rating';

export interface LibraryStatus {
  error: null | string;
  finishedAt: null | string;
  itemCount: null | number;
  jobStatus: null | string;
  masterCount: number;
  mediaKind: string;
  queuedAt: null | string;
}

export interface LiveChannel {
  categoryId: null | string;
  epgChannelId: null | string;
  hasCatchup: boolean;
  /** Days of recordings the provider keeps (`tv_archive_duration`); null or missing when it does not say (issue #247). */
  catchupDays?: null | number;
  id: string;
  logoUrl: null | string;
  name: string;
  number: null | number;
}

export interface LoginRequest {
  password: string;
  providerType?: null | string;
  serverUrl: string;
  username: string;
}

export interface LoginResponse {
  account: AccountDto;
  expiresAt: string;
  profiles: ProfileDto[];
  token: string;
}

export interface MasterCard {
  bestQuality: null | string;
  id: string;
  /** "CAM", "TS", "TC" or "SCR" when every version is such a copy (D-141); missing in cards kept from before. */
  lowSource?: null | string;
  posterUrl: null | string;
  rating: null | number;
  title: string;
  variantCount: number;
  year: null | number;
}

export interface MasterDetails {
  bestQuality: null | string;
  id: string;
  posterUrl: null | string;
  rating: null | number;
  /**
   * How the user's splits and merges made the title (issue #243): other titles were merged into it, or it is a version
   * split off another title. Missing where titles cannot be split or merged (no library database).
   */
  regrouping?: { merged: boolean; splitOff: boolean };
  title: string;
  variants: VariantInfo[];
  year: null | number;
}

export interface MediaCategory {
  id: string;
  kind: MediaKind;
  name: string;
}

export type MediaKind = 'live' | 'movie' | 'series';

export interface MovieDetails {
  backdropUrls: string[];
  cast: null | string;
  director: null | string;
  durationSeconds: null | number;
  genre: null | string;
  plot: null | string;
  releaseDate: null | string;
  summary: MovieSummary;
  tmdbId: null | string;
  trailerYoutubeId: null | string;
}

export interface MovieSummary {
  addedAt: null | string;
  categoryId: null | string;
  containerExtension: null | string;
  id: string;
  name: string;
  posterUrl: null | string;
  rating: null | number;
  tmdbId: null | string;
}

export interface PlaybackInfo {
  container: string;
  deliveryMode: string;
  isLive: boolean;
  url: string;
}

export interface ProfileDto {
  avatarKey: null | string;
  id: string;
  isKids: boolean;
  name: string;
}

export interface ProfileRequest {
  avatarKey?: null | string;
  isKids: boolean;
  name: string;
}

export interface ProgressDto {
  containerExtension: null | string;
  durationSeconds: number;
  episodeNumber: null | number;
  itemId: string;
  kind: string;
  masterId: null | string;
  positionSeconds: number;
  posterUrl: null | string;
  seasonNumber: null | number;
  seriesId: null | string;
  title: string;
  updatedAt: string;
}

export interface ProgressRequest {
  containerExtension?: null | string;
  durationSeconds: number;
  episodeNumber?: null | number;
  masterId?: null | string;
  positionSeconds: number;
  posterUrl?: null | string;
  seasonNumber?: null | number;
  seriesId?: null | string;
  title: string;
}

export interface Season {
  coverUrl: null | string;
  episodes: Episode[];
  name: string;
  number: number;
}

export interface SeriesDetails {
  backdropUrls: string[];
  cast: null | string;
  director: null | string;
  seasons: Season[];
  summary: SeriesSummary;
  trailerYoutubeId: null | string;
}

export interface SeriesSummary {
  categoryId: null | string;
  genre: null | string;
  id: string;
  lastModifiedAt: null | string;
  name: string;
  plot: null | string;
  posterUrl: null | string;
  rating: null | number;
  releaseDate: null | string;
  tmdbId: null | string;
}

export interface VariantInfo {
  audioLanguages: string[];
  audioTag: null | string;
  categoryId: null | string;
  containerExtension: null | string;
  isHdr: boolean;
  label: string;
  quality: null | string;
  rawTitle: string;
  source: null | string;
  streamId: string;
  subtitleLanguages: string[];
}

export interface WatchlistDto {
  addedAt: string;
  masterId: string;
  posterUrl: null | string;
  section: LibrarySection;
  title: string;
  year: null | number;
  /**
   * Read from the library when the list loads, not saved: the cover's quality badge (4K, TS…) and versions. The badge
   * and `inLanguages` come from the versions in the profile's languages (DECISIONS.md#d-235).
   */
  quality?: Pick<MasterCard, 'bestQuality' | 'lowSource' | 'rating' | 'variantCount'> & {
    /** The quality tags of the versions in the profile's languages; null when it has none in them; missing without languages. */
    inLanguages?: Pick<MasterCard, 'bestQuality' | 'lowSource'> | null;
  };
  /** Saved: the provider items (stream ids) of the title, to find it again when a rename changes its id (issue #216). */
  streamIds?: string[];
  /**
   * Saved: the cinema copy (CAM, TS…) a movie was last seen as, until its upgrade to a better copy has been shown
   * (DECISIONS.md#d-176).
   */
  lowSourceSeen?: string;
}

/** A My List entry's cinema copy to remember (DECISIONS.md#d-176); null forgets it. */
export interface WatchlistLowSource {
  section: LibrarySection;
  masterId: string;
  lowSource: string | null;
}

export interface WatchlistRequest {
  posterUrl?: null | string;
  title: string;
  year?: null | number;
}

/** Client-side extension of LibraryStatus: the stage and how many titles have been read (D-088). */
/** `waiting`: downloaded, waiting for the other kind to finish grouping (D-093). */
export type LibraryStage = 'downloading' | 'waiting' | 'grouping';
/** What an update changed against the last library (D-119); none on a first build. */
export interface LibraryChanges {
  added: number;
  changed: number;
  removed: number;
}

export type LibraryStatusProgress = LibraryStatus & {
  stage?: LibraryStage | null;
  parsedCount?: number | null;
  changes?: LibraryChanges | null;
  /** The update left this kind's titles as they were, so lists already shown still hold (DECISIONS.md#d-260). */
  unchanged?: boolean;
};
/** The same stream on the provider's announced stream server (D-088). */
export type PlaybackInfoWithAlternates = PlaybackInfo & { alternateUrls?: string[] };
export type SortOrder = 'asc' | 'desc';

/** Sections of the provider's catalog and of the grouped library. */
export type CatalogSection = 'live' | 'movies' | 'series';
export type LibrarySection = 'movies' | 'series';
export type PlaybackKind = 'live' | 'movie' | 'episode';
export type ProgressKind = 'movie' | 'episode';

/** Error codes the app uses (`ApiError.code`). */
export type ApiErrorCode =
  | 'validation_failed'
  | 'invalid_provider_credentials'
  | 'provider_credentials_rejected'
  | 'provider_unavailable'
  | 'unauthorized'
  | 'not_found'
  | 'network_error'
  | 'timeout'
  | 'aborted'
  | 'http_error';

import { requireNativeModule, requireNativeViewManager, type NativeModule } from 'expo-modules-core';
import type { ComponentType, ReactNode, Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type {
  ExternalPlayerResult,
  ListPiece,
  MemoryInfo,
  NativeDownload,
  TvPlayerViewProps,
  TvPlayerViewRef,
  UpdateCheck,
  WatchNextRow,
} from './types-only';

export * from './types-only';

type TvMediaEvents = {
  onDownloadsChanged(event: { downloads: NativeDownload[] }): void;
  /** Phone-to-TV pairing: a request reached the TV's pairing server; answer with `respondPairing` (D-060). */
  onPairingRequest(event: { id: string; body: string }): void;
  /** Remote play: a paired phone sent a command; answer with `respondRemote` (D-061). */
  onRemoteRequest(event: { id: string; body: string }): void;
  /** Self-update download progress (D-062). `total` is -1 when unknown. */
  onUpdateProgress(event: { bytes: number; total: number }): void;
  /** A title of this app was chosen in the home screen's "Continue watching" row while the app runs (D-147). */
  onWatchNextOpen(event: { id: string }): void;
  /** Another player opened with `openExternalPlayer` returned: where it stopped, in ms (issue #234). `durationMs` 0: unknown. */
  onExternalPlayerResult(event: { positionMs: number; durationMs: number }): void;
};

declare class TvMediaModule extends NativeModule<TvMediaEvents> {
  /** HTTP User-Agent for playback and downloads (persisted natively). */
  setUserAgent(userAgent: string): void;
  listDownloads(): NativeDownload[];
  /** True when the FFmpeg audio decoders are bundled in this build (D-059). */
  ffmpegAudioAvailable(): boolean;
  /**
   * A progress bar preview frame (D-180): the key frame nearest `timeMs` of the stream at `uri`, `width` px wide, as a
   * JPEG data URI; null when the stream gives none. Keeps a second connection to the stream until `releasePreview`.
   */
  previewFrame(uri: string, timeMs: number, width: number): Promise<string | null>;
  releasePreview(): void;
  /** The native crash of the last run (stack trace), once; null when it ended normally (D-039). */
  takeLastCrash(): string | null;
  /** True on mobile data and on Wi-Fi the user marked as metered (D-277). */
  isNetworkMetered(): boolean;
  /** Java heap limit and use, and the device's RAM, in MB (D-039). */
  memoryInfo(): MemoryInfo;
  /**
   * Provider lists read on a background thread (D-115); see `ListReader` in @iptv/shared. `guideFromMs` > 0: an XMLTV
   * guide, cut into batches of the programmes that overlap [guideFromMs, guideToMs) (issue #119). `save`
   * ("movie:lib1_r", with the last library "movie:lib2_r:lib1" to save only what changed, D-262; else empty): a movie or series list saved into that library items table; only its end comes back
   * (D-135).
   */
  openList(
    url: string,
    headers: Record<string, string>,
    timeoutMs: number,
    batchChars: number,
    guideFromMs: number,
    guideToMs: number,
    save: string,
  ): Promise<{ id: number; status: number }>;
  readList(id: number): Promise<ListPiece>;
  closeList(id: number): void;
  /** SHA-1 hex digests of plain-ASCII texts separated by "\n", one after another, over every core (D-093, D-135). */
  sha1Batch(texts: string): Promise<string>;
  /**
   * Provider names read in the system WebView, off the JavaScript thread (issue #228, D-188): a JSON array of names in,
   * a JSON array of `nameRow` results out. Rejects when the WebView is missing or fails.
   */
  parseNames(names: string): Promise<string>;
  /** The library database (D-121): `[{ sql, rows? }]` as JSON, run in one transaction. */
  dbRun(statements: string): Promise<void>;
  /** Database calls that waited behind others since the last ask (DECISIONS.md#d-259). */
  dbWaits?(): { calls: number; totalMs: number; longestMs: number };
  /** The rows of a query as a JSON array of arrays; `params` is a JSON array (D-121). */
  dbQuery(sql: string, params: string): Promise<string>;
  startDownload(id: string, uri: string, isHls: boolean, metadata: string): void;
  pauseDownload(id: string): void;
  resumeDownload(id: string): void;
  removeDownload(id: string): void;
  /** Removes every download (sign-out, account change). */
  removeAllDownloads(): void;
  /** Opens the stream in another video player app (D-057). */
  openExternalPlayer(
    uri: string,
    mimeType: string,
    title: string,
    headers: Record<string, string>,
    positionMs: number,
  ): ExternalPlayerResult;
  /** TV: starts the pairing server on the home network (D-060). `host` is null when not connected. */
  startPairing(): { host: string | null; port: number; key: string };
  respondPairing(id: string, status: number, body: string): void;
  stopPairing(): void;
  /** TV: starts the remote-play server on the first free port of `ports` (D-061). */
  startRemote(ports: number[]): { host: string | null; port: number };
  respondRemote(id: string, status: number, body: string): void;
  stopRemote(): void;
  /** 32 random bytes (SecureRandom), base64. */
  randomKey(): string;
  /** The device's name from Settings, else its model. */
  deviceName(): string;
  /** Closes the app like "Force stop": leaves the recent apps and ends the process. */
  closeApp(): Promise<void>;
  /** Self-update (D-062). */
  installedVersion(): { versionCode: number; versionName: string | null };
  downloadUpdate(url: string, sha256: string | null): Promise<string>;
  checkUpdate(path: string): UpdateCheck;
  canInstallUpdates(): boolean;
  openInstallSettings(): void;
  /** Opens the Android installer on top of the app (D-070). */
  installUpdate(path: string): Promise<void>;
  /**
   * The guide reminders as system alarms, also with the app closed: a phone notifies at the start (issue #263, D-222),
   * a TV opens the app (issue #309).
   * `list`: JSON `[{ id, startMs, title, text }]`, the whole list each time (taken-off ones are cancelled).
   */
  scheduleReminders(list: string, channelName: string): void;
  /** TV (issue #309): "Display over other apps" is allowed, so a reminder can open the app when it starts. */
  canOpenOverOtherApps(): boolean;
  /** Opens the system screen that allows it; false when the TV has none. */
  openOverOtherAppsSettings(): boolean;
  /** Android TV / Google TV home screen "Continue watching" (Watch Next, D-147): this app's rows; none on phones. */
  watchNextRows(): Promise<WatchNextRow[]>;
  /** Applies `{ insert: WatchNextEntry[], update: { rowId, entry }[], remove: rowId[] }` (JSON) to those rows. */
  applyWatchNext(plan: string): Promise<void>;
  /** The id of the title the app was opened with from that row, once; null otherwise. */
  takeWatchNextOpen(): string | null;
  /** Phone player (issue #184, D-046): the app window's screen brightness, 0–1 (the system's while none is set). */
  brightness(): number;
  /** Sets the window's brightness (at least 1 %); a value below 0 gives it back to the system. */
  setBrightness(level: number): Promise<void>;
  /** The media volume, 0–1. */
  volume(): number;
  /** Sets the media volume to its nearest step, without the system's volume panel; returns the new volume, 0–1. */
  setVolume(level: number): number;
  /** False where the system has no file or folder picker (Chromecast, D-270). */
  canPickFiles(): boolean;
  /** Whether the device has a camera to scan QR codes with (D-178). */
  hasCamera(): boolean;
  /** Scans a QR code with Google's code scanner; null when cancelled. */
  scanQrCode(): Promise<string | null>;
}

/** Media3 DownloadManager bridge (android/src/main/java/expo/modules/tvmedia/TvMediaModule.kt). */
export const TvMedia = requireNativeModule<TvMediaModule>('TvMedia');

/** Slows a held ↑ or ↓ for what is inside it (D-267). */
export const HeldKeyView = requireNativeViewManager('TvMedia', 'HeldKeyView') as ComponentType<{
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}>;

/**
 * A WebView that shows the given page and reports what the page tells `TrailerBridge` (DECISIONS.md#d-277). It never
 * takes the focus or a touch; unmounting destroys it.
 */
export const TrailerView = requireNativeViewManager('TvMedia', 'TrailerView') as ComponentType<{
  style?: StyleProp<ViewStyle>;
  html: string;
  paused?: boolean;
  onTrailerState?(event: { nativeEvent: { state: string } }): void;
}>;

/** ExoPlayer surface without built-in controls. */
export const TvPlayerView = requireNativeViewManager('TvMedia') as ComponentType<TvPlayerViewProps & { ref?: Ref<TvPlayerViewRef> }>;

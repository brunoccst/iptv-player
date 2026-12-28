import { forwardRef, useImperativeHandle, type ReactNode } from 'react';
import { View } from 'react-native';
import type {
  ExternalPlayerResult,
  NativeDownload,
  TvPlayerViewProps,
  TvPlayerViewRef,
  WatchNextEntry,
  WatchNextRow,
} from '../modules/tv-media/src/types-only';
import { sha1Hex } from '../../../packages/shared/src/direct/normalizer/sha1';
import { nameRow } from '../../../packages/shared/src/direct/nameRow';

export type * from '../modules/tv-media/src/types-only';

type Listener = (event: { downloads: NativeDownload[] }) => void;
type PairingListener = (event: { id: string; body: string }) => void;
/** 32 fixed bytes, base64: the key the fake TV pairing server hands out. */
export const PAIRING_KEY = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i + 1)));

/** In-memory stand-in for the native TvMedia module. Tests inspect `downloads` and `calls`. */
export const nativeState = {
  downloads: [] as NativeDownload[],
  listeners: new Set<Listener>(),
  calls: [] as string[],
  /** The guide reminders' system alarms last handed over (issue #263), parsed. */
  reminderAlarms: [] as { id: string; startMs: number; title: string; text: string }[],
  /** TV: "Display over other apps" (issue #309). */
  overOtherApps: true,
  externalPlayerResult: 'chooser' as ExternalPlayerResult,
  ffmpegAudio: false,
  /** The native crash the last run left (D-039). */
  lastCrash: null as string | null,
  /** Phone-to-TV pairing (D-060): TV server state and what the phone's scanner returns. */
  pairingHost: '192.168.1.20' as string | null,
  pairingRunning: false,
  pairingListeners: new Set<PairingListener>(),
  pairingReplies: new Map<string, (reply: { status: number; body: string }) => void>(),
  scanResult: null as string | null,
  hasCamera: true,
  /** Phones: on mobile data (D-277). */
  metered: false,
  canPickFiles: true,
  /** Remote play (D-061): the TV's remote server. */
  remoteRunning: false,
  remoteListeners: new Set<PairingListener>(),
  /** Delivers a request to the running remote server, like a paired phone would. */
  remoteRequest(body: string): Promise<{ status: number; body: string }> {
    const id = `remote-${this.pairingReplies.size + 1}-${Date.now()}`;
    return new Promise((resolve) => {
      this.pairingReplies.set(id, resolve);
      this.remoteListeners.forEach((listener) => listener({ id, body }));
    });
  },
  /** Self-update (D-062). */
  versionCode: 31,
  versionName: '1.0.0' as string | null,
  canInstall: true,
  updateVerdict: 'ok' as 'ok' | 'not-newer' | 'other-app' | 'other-key',
  updateListeners: new Set<(event: { bytes: number; total: number }) => void>(),
  /** The home screen's "Continue watching" rows of the app (D-147), the title the app was started from, and listeners. */
  watchNext: [] as (WatchNextRow & { entry: WatchNextEntry })[],
  watchNextLaunch: null as string | null,
  watchNextListeners: new Set<(event: { id: string }) => void>(),
  externalPlayerListeners: new Set<(event: { positionMs: number; durationMs: number }) => void>(),
  /** Another player opened with `openExternalPlayer` returns, stopped at `positionMs` (issue #234). */
  returnFromExternalPlayer(positionMs: number, durationMs: number) {
    this.externalPlayerListeners.forEach((listener) => listener({ positionMs, durationMs }));
  },
  /** Phone player (D-046): the window's brightness (-1: the system's, which is `systemBrightness`) and the media volume in steps. */
  brightness: -1,
  systemBrightness: 0.5,
  volumeStep: 5,
  volumeSteps: 15,
  /** Chooses a title in the home screen's row while the app runs. */
  openWatchNext(id: string) {
    this.watchNextListeners.forEach((listener) => listener({ id }));
  },
  /** Delivers a request to the running pairing server, like a phone on the network would. */
  pairingRequest(body: string): Promise<{ status: number; body: string }> {
    const id = `req-${this.pairingReplies.size + 1}-${Date.now()}`;
    return new Promise((resolve) => {
      this.pairingReplies.set(id, resolve);
      this.pairingListeners.forEach((listener) => listener({ id, body }));
    });
  },
  emit() {
    this.listeners.forEach((listener) => listener({ downloads: [...this.downloads] }));
  },
  reset() {
    this.downloads = [];
    this.calls = [];
    this.metered = false;
    this.externalPlayerResult = 'chooser';
    this.ffmpegAudio = false;
    this.lastCrash = null;
    this.pairingHost = '192.168.1.20';
    this.pairingRunning = false;
    this.pairingListeners.clear();
    this.pairingReplies.clear();
    this.scanResult = null;
    this.hasCamera = true;
    this.canPickFiles = true;
    this.remoteRunning = false;
    this.remoteListeners.clear();
    this.versionCode = 31;
    this.versionName = '1.0.0';
    this.canInstall = true;
    this.updateVerdict = 'ok';
    this.updateListeners.clear();
    this.watchNext = [];
    this.reminderAlarms = [];
    this.overOtherApps = true;
    this.watchNextLaunch = null;
    this.watchNextListeners.clear();
    this.externalPlayerListeners.clear();
    this.brightness = -1;
    this.systemBrightness = 0.5;
    this.volumeStep = 5;
  },
};

const lists = new Map<number, string>();
let nextListId = 1;
let nextWatchNextRow = 1;
const watchNextRow = (entry: WatchNextEntry, rowId: number) => ({
  rowId,
  id: entry.id,
  browsable: true,
  positionMs: entry.positionMs,
  lastEngagementMs: entry.lastEngagementMs,
  entry,
});

export const TvMedia = {
  isNetworkMetered: () => nativeState.metered,
  scheduleReminders: (list: string) => {
    nativeState.reminderAlarms = JSON.parse(list) as typeof nativeState.reminderAlarms;
  },
  canOpenOverOtherApps: () => nativeState.overOtherApps,
  openOverOtherAppsSettings: () => {
    nativeState.calls.push('over-other-apps-settings');
    return true;
  },
  setUserAgent: (userAgent: string) => void nativeState.calls.push(`user-agent:${userAgent}`),
  listDownloads: () => [...nativeState.downloads],
  ffmpegAudioAvailable: () => nativeState.ffmpegAudio,
  previewFrame: async (uri: string, timeMs: number) => {
    nativeState.calls.push(`preview:${uri}@${timeMs}`);
    return `data:image/jpeg;base64,frame-${timeMs}`;
  },
  releasePreview: () => void nativeState.calls.push('preview-release'),
  takeLastCrash: () => {
    const crash = nativeState.lastCrash;
    nativeState.lastCrash = null;
    return crash;
  },
  memoryInfo: () => ({
    javaHeapMaxMb: 192,
    javaHeapUsedMb: 20,
    memoryClassMb: 192,
    largeMemoryClassMb: 512,
    deviceRamMb: 1400,
    deviceFreeRamMb: 500,
    lowRamDevice: false,
  }),
  // Lists: fetched with the test's fetch and handed over whole (the shared client parses a whole array as well).
  openList: async (url: string, headers: Record<string, string>) => {
    const response = await globalThis.fetch(url, { headers });
    const id = nextListId++;
    lists.set(id, await response.text());
    return { id, status: response.status };
  },
  readList: async (id: number) => {
    const text = lists.get(id) ?? '';
    return { kind: 'whole' as const, text, chars: text.length };
  },
  closeList: (id: number) => void lists.delete(id),
  sha1Batch: async (joined: string) => joined.split('\n').map(sha1Hex).join(''),
  parseNames: async (names: string) => JSON.stringify((JSON.parse(names) as string[]).map(nameRow)),
  // Tests use the fake API, not the provider: the library database is never reached.
  dbRun: async () => {
    throw new Error('no library database in tests');
  },
  dbQuery: async () => {
    throw new Error('no library database in tests');
  },
  brightness: () => (nativeState.brightness >= 0 ? nativeState.brightness : nativeState.systemBrightness),
  setBrightness: async (level: number) => {
    nativeState.brightness = level < 0 ? -1 : Math.min(1, Math.max(0.01, level));
  },
  volume: () => nativeState.volumeStep / nativeState.volumeSteps,
  setVolume: (level: number) => {
    nativeState.volumeStep = Math.round(Math.min(1, Math.max(0, level)) * nativeState.volumeSteps);
    return nativeState.volumeStep / nativeState.volumeSteps;
  },
  closeApp: async () => void nativeState.calls.push('close-app'),
  watchNextRows: async (): Promise<WatchNextRow[]> => nativeState.watchNext.map(({ entry: _entry, ...row }) => row),
  applyWatchNext: async (json: string) => {
    const plan = JSON.parse(json) as {
      insert: WatchNextEntry[];
      update: { rowId: number; entry: WatchNextEntry }[];
      remove: number[];
    };
    nativeState.calls.push(`watch-next:+${plan.insert.length}~${plan.update.length}-${plan.remove.length}`);
    nativeState.watchNext = nativeState.watchNext
      .filter((row) => !plan.remove.includes(row.rowId))
      .map((row) => {
        const change = plan.update.find((u) => u.rowId === row.rowId);
        return change ? watchNextRow(change.entry, row.rowId) : row;
      })
      .concat(plan.insert.map((entry) => watchNextRow(entry, nextWatchNextRow++)));
  },
  takeWatchNextOpen: () => {
    const id = nativeState.watchNextLaunch;
    nativeState.watchNextLaunch = null;
    return id;
  },
  addListener: ((
    event:
      'onDownloadsChanged' | 'onPairingRequest' | 'onRemoteRequest' | 'onUpdateProgress' | 'onWatchNextOpen' | 'onExternalPlayerResult',
    listener:
      | Listener
      | PairingListener
      | ((event: { bytes: number; total: number }) => void)
      | ((event: { id: string }) => void)
      | ((event: { positionMs: number; durationMs: number }) => void),
  ) => {
    const set = (
      event === 'onExternalPlayerResult'
        ? nativeState.externalPlayerListeners
        : event === 'onWatchNextOpen'
          ? nativeState.watchNextListeners
          : event === 'onPairingRequest'
            ? nativeState.pairingListeners
            : event === 'onRemoteRequest'
              ? nativeState.remoteListeners
              : event === 'onUpdateProgress'
                ? nativeState.updateListeners
                : nativeState.listeners
    ) as Set<typeof listener>;
    set.add(listener);
    return { remove: () => set.delete(listener) };
  }) as {
    (event: 'onDownloadsChanged', listener: Listener): { remove(): void };
    (event: 'onPairingRequest' | 'onRemoteRequest', listener: PairingListener): { remove(): void };
    (event: 'onUpdateProgress', listener: (event: { bytes: number; total: number }) => void): { remove(): void };
    (event: 'onWatchNextOpen', listener: (event: { id: string }) => void): { remove(): void };
    (event: 'onExternalPlayerResult', listener: (event: { positionMs: number; durationMs: number }) => void): { remove(): void };
  },
  startPairing: () => {
    nativeState.pairingRunning = true;
    nativeState.calls.push('pairing-start');
    return { host: nativeState.pairingHost, port: 38123, key: PAIRING_KEY };
  },
  respondPairing: (id: string, status: number, body: string) => {
    nativeState.pairingReplies.get(id)?.({ status, body });
    nativeState.pairingReplies.delete(id);
  },
  stopPairing: () => {
    nativeState.pairingRunning = false;
    nativeState.calls.push('pairing-stop');
  },
  hasCamera: () => nativeState.hasCamera,
  canPickFiles: () => nativeState.canPickFiles,
  scanQrCode: async () => nativeState.scanResult,
  startRemote: (ports: number[]) => {
    nativeState.remoteRunning = true;
    return { host: nativeState.pairingHost, port: ports[0]! };
  },
  respondRemote: (id: string, status: number, body: string) => {
    nativeState.pairingReplies.get(id)?.({ status, body });
    nativeState.pairingReplies.delete(id);
  },
  stopRemote: () => {
    nativeState.remoteRunning = false;
  },
  randomKey: () => btoa(String.fromCharCode(...Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))),
  deviceName: () => 'Living room TV',
  installedVersion: () => ({ versionCode: nativeState.versionCode, versionName: nativeState.versionName }),
  downloadUpdate: async (url: string, sha256: string | null) => {
    nativeState.calls.push(`update-download:${url}:${sha256}`);
    nativeState.updateListeners.forEach((listener) => listener({ bytes: 50, total: 100 }));
    return '/cache/updates/update.apk';
  },
  checkUpdate: () => nativeState.updateVerdict,
  canInstallUpdates: () => nativeState.canInstall,
  openInstallSettings: () => void nativeState.calls.push('update-settings'),
  installUpdate: async (path: string) => void nativeState.calls.push(`update-install:${path}`),
  startDownload: (id: string, uri: string, isHls: boolean, metadata: string) => {
    nativeState.calls.push(`start:${id}:${uri}:${isHls}`);
    nativeState.downloads.push({ id, state: 'queued', percent: 0, bytesDownloaded: 0, metadata, failureReason: 0 });
  },
  pauseDownload: (id: string) => nativeState.calls.push(`pause:${id}`),
  resumeDownload: (id: string) => nativeState.calls.push(`resume:${id}`),
  removeDownload: (id: string) => {
    nativeState.calls.push(`remove:${id}`);
    nativeState.downloads = nativeState.downloads.filter((d) => d.id !== id);
  },
  removeAllDownloads: () => {
    nativeState.calls.push('remove-all');
    nativeState.downloads = [];
  },
  openExternalPlayer: (uri: string, mimeType: string, title: string, headers: Record<string, string>, positionMs: number) => {
    nativeState.calls.push(`external:${uri}:${mimeType}:${title}:${JSON.stringify(headers)}:${positionMs}`);
    return nativeState.externalPlayerResult;
  },
};

/** Latest props + ref calls of the mounted TvPlayerView. */
export const playerState = {
  props: null as TvPlayerViewProps | null,
  seeks: [] as number[],
  trackSelections: [] as string[],
  subtitles: [] as { text: string; language: string; label: string }[],
  reset() {
    this.props = null;
    this.seeks = [];
    this.trackSelections = [];
    this.subtitles = [];
  },
};

/** The mounted Home trailer: its page and how to report what it plays. */
export const trailerView = {
  props: null as null | { html: string; paused?: boolean; onTrailerState?(event: { nativeEvent: { state: string } }): void },
};
export function TrailerView(props: NonNullable<typeof trailerView.props>) {
  trailerView.props = props;
  return <View testID="trailer" />;
}

export function HeldKeyView({ children }: { children?: ReactNode }) {
  return <View testID="held-key">{children}</View>;
}

export const TvPlayerView = forwardRef<TvPlayerViewRef, TvPlayerViewProps>(function TvPlayerView(props, ref) {
  playerState.props = props;
  useImperativeHandle(ref, () => ({
    seekTo: async (ms: number) => void playerState.seeks.push(ms),
    selectTrack: async (type: string, group: number, track: number) => void playerState.trackSelections.push(`${type}:${group}:${track}`),
    addSubtitle: async (text: string, language: string, label: string) => {
      playerState.subtitles.push({ text, language, label });
      return true;
    },
  }));
  return <View testID="tv-player-view" />;
});

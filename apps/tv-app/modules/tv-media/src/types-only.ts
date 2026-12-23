import type { NativeSyntheticEvent, ViewProps } from 'react-native';

export type NativeDownloadState = 'queued' | 'downloading' | 'paused' | 'completed' | 'failed' | 'removing' | 'unknown';

export interface NativeDownload {
  id: string;
  state: NativeDownloadState;
  /** 0..100, null when unknown. */
  percent: number | null;
  bytesDownloaded: number;
  /** Opaque JSON passed to `startDownload`. */
  metadata: string;
  failureReason: number;
}

export interface PlayerSource {
  uri?: string | null;
  offlineId?: string | null;
  isHls?: boolean;
  startPositionMs?: number;
  /** Which audio decoders the player tries first (D-059). */
  audioDecoder?: AudioDecoderChoice;
}

/** `device` (default): the device's decoders first, FFmpeg for the rest; `ffmpeg`: FFmpeg first. */
export type AudioDecoderChoice = 'device' | 'ffmpeg';

export interface PlayerStatusEvent {
  state: 'idle' | 'buffering' | 'ready' | 'ended';
  isPlaying: boolean;
  /** The player paused itself because the headphones or Bluetooth headset went away (#83). */
  pausedByAudioOutput?: boolean;
}

export interface PlayerProgressEvent {
  positionMs: number;
  durationMs: number;
  bufferedMs: number;
  isLive: boolean;
}

export interface PlayerTrack {
  type: 'audio' | 'text';
  groupIndex: number;
  trackIndex: number;
  label: string;
  language: string | null;
  selected: boolean;
}

export interface TvPlayerViewProps extends ViewProps {
  source: PlayerSource | null;
  paused: boolean;
  onStatus?(event: NativeSyntheticEvent<PlayerStatusEvent>): void;
  onProgress?(event: NativeSyntheticEvent<PlayerProgressEvent>): void;
  onTracks?(event: NativeSyntheticEvent<{ tracks: PlayerTrack[] }>): void;
  onEnd?(event: NativeSyntheticEvent<Record<string, never>>): void;
  onError?(event: NativeSyntheticEvent<{ message: string; code: string; detail?: string }>): void;
  /** The TV went to standby or the app left the screen: the player paused and closed its stream (D-255). */
  onStandby?(event: NativeSyntheticEvent<Record<string, never>>): void;
  /**
   * Phones: with labels (the small window's button, in the app's language), leaving the app while this view plays keeps
   * the video in a picture-in-picture window (D-256). Null or missing: it does not.
   */
  pictureInPicture?: { play: string; pause: string } | null;
  /** `active`: the video entered or left the small window. `paused`: its play/pause button was pressed. */
  onPictureInPicture?(event: NativeSyntheticEvent<{ active?: boolean; paused?: boolean }>): void;
}

export interface TvPlayerViewRef {
  seekTo(positionMs: number): Promise<void>;
  /** `groupIndex` -1 turns text tracks off. */
  selectTrack(type: 'audio' | 'text', groupIndex: number, trackIndex: number): Promise<void>;
  /** Adds a SubRip subtitle to the streamed title and turns it on (D-111); false for downloads. */
  addSubtitle(text: string, language: string, label: string): Promise<boolean>;
}

/** `opened`: a default player took the stream; `chooser`: the system app chooser was shown; `none`: no player app. */
export type ExternalPlayerResult = 'opened' | 'chooser' | 'none';

/** What Android would say about a downloaded update (D-062): `other-key` means a different signing key. */
export type UpdateCheck = 'ok' | 'not-newer' | 'other-app' | 'other-key';

/** What the app may use and the device has, in MB (D-039). */
export interface MemoryInfo {
  javaHeapMaxMb: number;
  javaHeapUsedMb: number;
  memoryClassMb: number;
  largeMemoryClassMb: number;
  deviceRamMb: number;
  deviceFreeRamMb: number;
  lowRamDevice: boolean;
}

/** UI-thread frames counted for the TV list test (issue #230). */
export interface FrameStats {
  total: number;
  slow: number;
  dropped: number;
  longestMs: number;
}

/** A piece of a provider list read natively (D-115); the same shape as `ListPiece` in @iptv/shared. */
export type ListPiece =
  | { kind: 'batch'; text: string }
  | { kind: 'end'; chars: number }
  | { kind: 'whole'; text: string; chars: number }
  | { kind: 'incomplete'; text: string; chars: number }
  | { kind: 'error'; message: string };

/** A title for the home screen's "Continue watching" row (Watch Next, D-147). `id` comes back when it is chosen. */
export interface WatchNextEntry {
  id: string;
  type: 'movie' | 'episode';
  title: string;
  season: number | null;
  episode: number | null;
  posterUrl: string | null;
  positionMs: number;
  durationMs: number;
  lastEngagementMs: number;
  /** The episode after a finished one: Android's "next" type, without a position (D-258). */
  next?: boolean;
}

/** A row this app put in the home screen's "Continue watching"; `browsable` false once the person removed it there. */
export interface WatchNextRow {
  rowId: number;
  id: string | null;
  browsable: boolean;
  positionMs: number;
  lastEngagementMs: number;
}

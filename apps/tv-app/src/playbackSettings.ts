import { createStore } from 'zustand/vanilla';
import { appLog, errorMessage, type KeyValueStorage } from '@iptv/shared';
import type { AudioDecoderChoice } from '../modules/tv-media';

export const PLAYBACK_SETTINGS_KEY = 'settings.playback';

export interface PlaybackSettingsState {
  audioDecoder: AudioDecoderChoice;
  /** Phones: leaving the app while a video plays keeps it in a small window (D-256). This device only. */
  pictureInPicture: boolean;
  load(): Promise<void>;
  setAudioDecoder(choice: AudioDecoderChoice): Promise<void>;
  setPictureInPicture(on: boolean): Promise<void>;
}

/** Settings for the player (D-059). Included in backups (D-056), so a reinstall keeps the choice. */
export function createPlaybackSettings(storage: KeyValueStorage) {
  const save = ({ audioDecoder, pictureInPicture }: PlaybackSettingsState) =>
    storage.setItem(PLAYBACK_SETTINGS_KEY, JSON.stringify({ audioDecoder, pictureInPicture }));
  return createStore<PlaybackSettingsState>()((set, get) => ({
    audioDecoder: 'device',
    pictureInPicture: true,
    async load() {
      try {
        const saved = JSON.parse((await storage.getItem(PLAYBACK_SETTINGS_KEY)) ?? 'null') as {
          audioDecoder?: string;
          pictureInPicture?: boolean;
        } | null;
        set({
          audioDecoder: saved?.audioDecoder === 'ffmpeg' ? 'ffmpeg' : 'device',
          pictureInPicture: saved?.pictureInPicture !== false,
        });
      } catch (error) {
        appLog.warn('settings', `playback settings unreadable: ${errorMessage(error)}`);
      }
    },
    async setAudioDecoder(audioDecoder) {
      set({ audioDecoder });
      await save(get());
      appLog.info('settings', `audio decoder: ${audioDecoder}`);
    },
    async setPictureInPicture(pictureInPicture) {
      set({ pictureInPicture });
      await save(get());
      appLog.info('settings', `picture in picture: ${pictureInPicture ? 'on' : 'off'}`);
    },
  }));
}

export type PlaybackSettingsStore = ReturnType<typeof createPlaybackSettings>;

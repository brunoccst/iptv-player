import { Directory, File } from 'expo-file-system';
import { appLog, BACKUP_FILE_EXTENSION, errorMessage, t } from '@iptv/shared';
import type { ScreenHost } from '@iptv/screens';
import { appContext, backupStorages, playbackSettings } from './appContext';
import { appConfig } from './config';
import { openPairingDialog } from './pairing/PairingDialogs';
import { TvMedia } from '../modules/tv-media';

/** The system pickers reject when the user backs out; that is not an error. */
const cancelled = (error: unknown) => /cancel/i.test(`${(error as { code?: string }).code ?? ''} ${errorMessage(error)}`);

/** Where the TV and phone keep backups (D-056, DECISIONS.md#d-216): a place the user picks (Downloads, USB stick, …). */
export const backupFiles: ScreenHost['backup'] = {
  storages: backupStorages,
  fileName: () => `${appConfig.appSlug}-backup-${new Date().toISOString().slice(0, 10)}${BACKUP_FILE_EXTENSION}`,
  contents: () =>
    t(
      'Saves your sign-in, server settings, profiles, parental PIN, watch progress, My List and playback settings to a file. Restore it after reinstalling the app or on another device. The file is not encrypted and contains your IPTV sign-in, so keep it private.',
    ),
  async save(name, text) {
    try {
      const folder = await Directory.pickDirectoryAsync();
      const started = Date.now();
      folder.createFile(name, 'application/octet-stream').writeSync(text);
      appLog.info('backup', `file saved in ${Date.now() - started} ms`);
      return t('Saved {name}. Keep it private: it contains your IPTV sign-in.', { name });
    } catch (error) {
      if (cancelled(error)) return null;
      throw error;
    }
  },
  // Android TV answers the system pickers with a placeholder that only says no app can do this (D-269).
  canPickFiles: () => TvMedia.canPickFiles(),
  syncInstead: () => openPairingDialog(),
  async pick() {
    try {
      const picked = await File.pickFileAsync();
      return picked.canceled ? null : picked.result;
    } catch (error) {
      if (cancelled(error)) return null;
      throw error;
    }
  },
  restored: async () => {
    await Promise.all([appContext.reload(), playbackSettings.getState().load()]);
  },
  failure(error) {
    appLog.warn('backup', errorMessage(error));
    return t('The file could not be read or saved. On a TV, a file manager app may be needed to pick folders and files.');
  },
};

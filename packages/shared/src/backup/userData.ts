import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { CREDENTIALS_KEY, profilesKey, progressKey, watchlistKey } from '../direct/directApiClient';
import { removalsKey } from '../direct/removals';
import { titleRulesKey } from '../direct/titleRules';
import { pinStorageKey } from '../stores/pinStore';
import { SESSION_STORAGE_KEY } from '../stores/sessionStore';
import type { KeyValueStorage } from '../stores/storage';
import { asciiJson, fromAscii, fromBase64, parseJson, utf8 } from '../utils/bytes';
import { t } from '../i18n/i18n';

/**
 * User-data backup (D-056): the device's settings and per-profile data in one file, so a reinstall or a new device
 * starts where the old one left off. Library caches and downloads stay out (they are rebuilt or tied to the device).
 * The file is not encrypted and holds the IPTV sign-in (DECISIONS.md#d-263). Version 1 files were encrypted with a
 * password and still restore.
 */
export const BACKUP_FORMAT = 'iptv-player-backup';
export const BACKUP_VERSION = 2;
export const BACKUP_FILE_EXTENSION = '.iptvbackup';

export interface BackupStorages {
  /** Session, provider credentials, PIN. */
  secure: KeyValueStorage;
  /** Direct-mode profiles, progress and My List (native apps; the web has none). */
  data?: KeyValueStorage;
  /** App settings kept in `data` for the whole device, not per account (e.g. the TV app's playback settings). */
  settingsKeys?: string[];
}

interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  /**
   * The contents as JSON text (version 2), or sealed and base64 (version 1). A string in both, so that version 1 apps
   * answer "made by a newer version" rather than "not a backup".
   */
  data: string;
}

/** A version 1 file, encrypted with a password. */
interface EncryptedBackupFile extends BackupFile {
  kdf: { name: 'PBKDF2-SHA256'; iterations: number; salt: string };
  cipher: 'XChaCha20-Poly1305';
  nonce: string;
}

/** Stored values by key, as the backup and the phone-to-TV pairing (D-060) carry them. */
export interface UserDataContents {
  secure: Record<string, string>;
  data: Record<string, string>;
}
type BackupContents = UserDataContents;

export type BackupError = 'no-data' | 'not-a-backup' | 'wrong-password' | 'damaged' | 'newer-version';

export class BackupFailure extends Error {
  constructor(readonly reason: BackupError) {
    super(backupMessage(reason));
  }
}

export function backupMessage(reason: BackupError): string {
  switch (reason) {
    case 'no-data':
      return t('There is nothing to back up yet. Sign in first.');
    case 'not-a-backup':
      return t('This file is not a backup from this app.');
    case 'wrong-password':
      return t('Wrong password, or the file is damaged.');
    case 'damaged':
      return t('This backup file is damaged.');
    case 'newer-version':
      return t('This backup was made by a newer version of the app. Update the app first.');
  }
}

const deriveKey = (password: string, salt: Uint8Array, iterations: number) =>
  pbkdf2Async(sha256, utf8(password), salt, { c: iterations, dkLen: 32, asyncTick: 20 });

/** Keys that exist for the signed-in account on this device. */
export async function collectUserData(storages: BackupStorages): Promise<BackupContents> {
  const secure: Record<string, string> = {};
  const data: Record<string, string> = {};
  const read = async (storage: KeyValueStorage, key: string, into: Record<string, string>) => {
    const value = await storage.getItem(key);
    if (value !== null) into[key] = value;
  };

  for (const key of [SESSION_STORAGE_KEY, CREDENTIALS_KEY]) await read(storages.secure, key, secure);
  const session = parseJson<{ account?: { id: string }; profiles?: { id: string }[] }>(secure[SESSION_STORAGE_KEY] ?? null);
  const accountId = session?.account?.id;
  if (!accountId) throw new BackupFailure('no-data');
  await read(storages.secure, pinStorageKey(accountId), secure);

  if (storages.data) {
    await read(storages.data, profilesKey(accountId), data);
    await read(storages.data, removalsKey(accountId), data);
    await read(storages.data, titleRulesKey(accountId), data);
    const profiles = parseJson<{ id: string }[]>(data[profilesKey(accountId)] ?? null) ?? session?.profiles ?? [];
    for (const { id } of profiles) {
      await read(storages.data, progressKey(id), data);
      await read(storages.data, watchlistKey(id), data);
    }
    for (const key of storages.settingsKeys ?? []) await read(storages.data, key, data);
  }
  return { secure, data };
}

/** The backup file's text. */
export async function exportUserData(storages: BackupStorages, now = new Date()): Promise<string> {
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: now.toISOString(),
    data: asciiJson(await collectUserData(storages)),
  };
  return JSON.stringify(file, null, 2);
}

function parseBackup(text: string): BackupFile | null {
  const file = parseJson<BackupFile>(text);
  return file && file.format === BACKUP_FORMAT && typeof file.data === 'string' ? file : null;
}

/** True for a version 1 file, which needs its password to be restored. */
export function isEncryptedBackup(text: string): boolean {
  return parseBackup(text)?.version === 1;
}

async function decrypt(file: EncryptedBackupFile, password: string): Promise<BackupContents> {
  try {
    const key = await deriveKey(password, fromBase64(file.kdf.salt), file.kdf.iterations);
    const plain = xchacha20poly1305(key, fromBase64(file.nonce)).decrypt(fromBase64(file.data));
    return JSON.parse(fromAscii(plain)) as BackupContents;
  } catch {
    throw new BackupFailure('wrong-password');
  }
}

const isValues = (values: unknown) =>
  typeof values === 'object' && values !== null && Object.values(values).every((value) => typeof value === 'string');

/** The contents of an unencrypted file. A changed or cut-off one is refused before anything is written. */
function readContents(data: string): BackupContents {
  const contents = parseJson<BackupContents>(data);
  if (!contents || !isValues(contents.secure) || !isValues(contents.data)) throw new BackupFailure('damaged');
  return contents;
}

/**
 * Restores a backup over this device's data for that account (other accounts' data stays). The app must then reload
 * its state (`AppContext.reload()`, or a page reload on the web). This device's downloads stay only if they belong to the
 * restored account (D-050). `password`: for a version 1 file only (`isEncryptedBackup`).
 */
export async function importUserData(storages: BackupStorages, text: string, password = ''): Promise<{ createdAt: string }> {
  const file = parseBackup(text);
  if (!file) throw new BackupFailure('not-a-backup');
  if (file.version > BACKUP_VERSION) throw new BackupFailure('newer-version');
  const contents = file.version === 1 ? await decrypt(file as EncryptedBackupFile, password) : readContents(file.data);

  for (const [key, value] of Object.entries(contents.secure ?? {})) await storages.secure.setItem(key, value);
  const data = storages.data ?? storages.secure;
  for (const [key, value] of Object.entries(contents.data ?? {})) await data.setItem(key, value);
  return { createdAt: file.createdAt };
}

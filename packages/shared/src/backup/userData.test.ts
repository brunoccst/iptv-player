import { describe, expect, it } from 'vitest';
import { createAppContext } from '../appContext';
import { CREDENTIALS_KEY, profilesKey, progressKey, watchlistKey } from '../direct/directApiClient';
import { titleRulesKey } from '../direct/titleRules';
import { pinStorageKey } from '../stores/pinStore';
import { PROFILE_PREFS_KEY } from '../stores/profilePrefsStore';
import { SESSION_STORAGE_KEY } from '../stores/sessionStore';
import { createMemoryStorage } from '../stores/storage';
import { createFakePanel } from '../testing/fakePanel';
import { BACKUP_FORMAT, exportUserData, importUserData, isEncryptedBackup } from './userData';
import { ENCRYPTED_BACKUP } from './encryptedBackup.fixture';

const account = { id: 'acc-1' };
const profiles = [
  { id: 'p1', name: 'Zoë' },
  { id: 'p2', name: 'Kids 🐻' },
];

function device() {
  const secure = createMemoryStorage({
    [SESSION_STORAGE_KEY]: JSON.stringify({ token: 'direct-x', account, profiles, activeProfileId: 'p1' }),
    [CREDENTIALS_KEY]: JSON.stringify({ serverUrl: 'http://panel/', username: 'demo', password: 'sécret' }),
    [pinStorageKey('acc-1')]: JSON.stringify({ salt: 's', hash: 'h' }),
    'unrelated.key': 'stays out',
  });
  const data = createMemoryStorage({
    [profilesKey('acc-1')]: JSON.stringify(profiles),
    [progressKey('p1')]: JSON.stringify([{ itemId: '55', positionSeconds: 100 }]),
    [watchlistKey('p2')]: JSON.stringify([{ section: 'series', masterId: 's1', title: 'Die Sendung mit der Maus' }]),
    [PROFILE_PREFS_KEY]: JSON.stringify({ p1: { favoriteChannels: [{ id: '2', name: 'Sports HD', logoUrl: null, categoryId: '1' }] } }),
    'direct.library.v3.acc-1.movie': 'huge cache stays out',
    // Splits and merges of titles (issue #267).
    [titleRulesKey('acc-1')]: JSON.stringify([{ kind: 'movie', rule: 'split', src: '7', dst: '', at: '2026-10-24T00:00:00.000Z' }]),
  });
  return { secure, data };
}

describe('user-data backup (D-056)', () => {
  it('round-trips settings, credentials, PIN, profiles, progress, My List and title splits to another device', async () => {
    const old = device();
    const text = await exportUserData({ ...old, settingsKeys: [PROFILE_PREFS_KEY] });
    const file = JSON.parse(text) as { format: string; data: string };
    expect(file.format).toBe(BACKUP_FORMAT);
    expect(isEncryptedBackup(text)).toBe(false);

    const fresh = { secure: createMemoryStorage(), data: createMemoryStorage() };
    await importUserData(fresh, text);
    for (const [key, value] of old.secure.data) if (key !== 'unrelated.key') expect(fresh.secure.data.get(key)).toBe(value);
    expect(fresh.secure.data.has('unrelated.key')).toBe(false);
    expect(fresh.data.data.get(progressKey('p1'))).toBe(old.data.data.get(progressKey('p1')));
    expect(fresh.data.data.get(watchlistKey('p2'))).toBe(old.data.data.get(watchlistKey('p2')));
    expect(fresh.data.data.get(profilesKey('acc-1'))).toBe(JSON.stringify(profiles));
    expect(fresh.data.data.get(titleRulesKey('acc-1'))).toBe(old.data.data.get(titleRulesKey('acc-1')));
    expect(fresh.data.data.get(PROFILE_PREFS_KEY)).toContain('Sports HD');
    expect([...fresh.data.data.keys()].some((key) => key.startsWith('direct.library'))).toBe(false);
  });

  it('includes the app settings it is told about, from the data storage', async () => {
    const old = device();
    await old.data.setItem('settings.playback', '{"audioDecoder":"ffmpeg"}');
    await old.data.setItem('settings.other', 'not listed, stays out');
    const text = await exportUserData({ ...old, settingsKeys: ['settings.playback'] });
    const fresh = { secure: createMemoryStorage(), data: createMemoryStorage() };
    await importUserData(fresh, text);
    expect(fresh.data.data.get('settings.playback')).toBe('{"audioDecoder":"ffmpeg"}');
    expect(fresh.data.data.has('settings.other')).toBe(false);
  });

  it('restores a version 1 file, which is encrypted, with its password only', async () => {
    expect(isEncryptedBackup(ENCRYPTED_BACKUP)).toBe(true);
    const target = { secure: createMemoryStorage(), data: createMemoryStorage() };
    await expect(importUserData(target, ENCRYPTED_BACKUP, 'wrong horse')).rejects.toMatchObject({ reason: 'wrong-password' });
    await expect(importUserData(target, ENCRYPTED_BACKUP)).rejects.toMatchObject({ reason: 'wrong-password' });
    expect(target.secure.data.size).toBe(0);
    await importUserData(target, ENCRYPTED_BACKUP, 'correct horse');
    expect(target.secure.data.get(CREDENTIALS_KEY)).toContain('sécret');
    expect(target.data.data.get('settings.playback')).toContain('ffmpeg');
  });

  it('refuses empty devices, foreign, newer and damaged files, and writes nothing', async () => {
    await expect(exportUserData({ secure: createMemoryStorage() })).rejects.toMatchObject({ reason: 'no-data' });
    const text = await exportUserData(device());
    const file = JSON.parse(text) as { data: string };
    const target = { secure: createMemoryStorage(), data: createMemoryStorage() };
    const refuses = (broken: string, reason: string) => expect(importUserData(target, broken)).rejects.toMatchObject({ reason });
    await refuses('{"hello":1}', 'not-a-backup');
    await refuses(text.slice(0, text.length / 2), 'not-a-backup');
    await refuses(text.replace('"version": 2', '"version": 99'), 'newer-version');
    await refuses(JSON.stringify({ ...file, data: file.data.slice(0, 40) }), 'damaged');
    await refuses(JSON.stringify({ ...file, data: '{"secure":{"session":1},"data":{}}' }), 'damaged');
    await refuses(JSON.stringify({ ...file, data: '{}' }), 'damaged');
    expect(target.secure.data.size + target.data.data.size).toBe(0);
  });

  it('writes the contents as text in `data`, so that version 1 apps say the file is from a newer version', async () => {
    const file = JSON.parse(await exportUserData(device())) as { version: number; data: unknown };
    expect(file.version).toBe(2);
    expect(typeof file.data).toBe('string');
  });

  it('works on the web, where one storage holds everything', async () => {
    const web = createMemoryStorage({
      [SESSION_STORAGE_KEY]: JSON.stringify({ token: 'tok', account, profiles, activeProfileId: null }),
      [pinStorageKey('acc-1')]: '{"salt":"a","hash":"b"}',
    });
    const text = await exportUserData({ secure: web });
    const restored = createMemoryStorage();
    await importUserData({ secure: restored }, text);
    expect(restored.data.get(pinStorageKey('acc-1'))).toBe('{"salt":"a","hash":"b"}');
  });

  it('a signed-out app restores a backup and is signed in after reload(), without a restart', async () => {
    const panel = createFakePanel();
    const config = { appName: 'Test', appSlug: 'test', apiBaseUrl: '' };
    const newDevice = () => {
      const storages = { secure: createMemoryStorage(), data: createMemoryStorage() };
      const app = createAppContext({ config, storage: storages.secure, fetch: panel.fetch, direct: { dataStorage: storages.data } });
      return { storages, app };
    };

    const old = newDevice();
    await old.app.stores.session.getState().login({ serverUrl: 'panel.test:8080', username: 'demo', password: 'demo' });
    const account = old.app.stores.session.getState().account;
    const text = await exportUserData(old.storages);

    const fresh = newDevice();
    await fresh.app.stores.session.getState().restore();
    expect(fresh.app.stores.session.getState().status).toBe('anonymous');
    // The direct client has already looked for a login and cached "none".
    await expect(fresh.app.api.auth.me()).rejects.toMatchObject({ status: 401 });
    await importUserData(fresh.storages, text);
    await fresh.app.reload();
    expect(fresh.app.stores.session.getState()).toMatchObject({ status: 'authenticated', account });
    expect(fresh.app.stores.session.getState().profiles).toEqual(old.app.stores.session.getState().profiles);
  });
});

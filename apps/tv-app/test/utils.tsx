import { pinStorageKey } from '@iptv/shared';
import * as SecureStore from 'expo-secure-store';
import { DeviceEventEmitter } from 'react-native';
import { createFakeApi, createFakeBackend, type FakeBackend } from '../../../packages/shared/src/testing/fakeBackend';
import { appContext, downloadsStore, navStore, playbackSettings, stores } from '../src/appContext';
import { pairingDialog } from '../src/pairing/PairingDialogs';
import { pairedTv } from '../src/pairing/remote';
import { nativeState, playerState } from './tvMediaMock';

export const profile = { id: 'p1', name: 'Alex', avatarKey: null, isKids: false };
export const account = {
  id: 'acc-1',
  providerType: 'xtream',
  serverUrl: 'http://panel/',
  username: 'demo',
  status: 'Active',
  expiresAt: null,
  maxConnections: 1,
};

/** Fresh fake data (`createFakeApi`, also on global fetch), signed-in session, empty caches. */
export function setupApp(options: { signedIn?: boolean } = {}): FakeBackend {
  const backend = createFakeBackend();
  globalThis.fetch = backend.fetch;
  appContext.replaceApi(
    createFakeApi(backend, {
      getToken: () => stores.session.getState().token,
      onUnauthorized: () => stores.session.getState().handleUnauthorized(),
    }),
  );
  backend.on('GET', '/api/profiles/p1/progress', { body: [] });
  if (options.signedIn === false) void SecureStore.deleteItemAsync('session');
  else {
    // App.restore() re-validates the stored session on mount.
    void SecureStore.setItemAsync('session', JSON.stringify({ token: 'tok', account, profiles: [profile], activeProfileId: 'p1' }));
    backend.on('GET', '/api/auth/me', { body: account });
    backend.on('GET', '/api/profiles', { body: [profile] });
  }
  nativeState.reset();
  playerState.reset();
  stores.library.getState().reset();
  stores.catalog.getState().reset();
  stores.epg.getState().reset();
  stores.progress.getState().reset();
  downloadsStore.setState({ records: {}, errors: {} });
  // No parental PIN unless a test sets one (D-054).
  void SecureStore.deleteItemAsync(pinStorageKey(account.id));
  stores.pin.setState({ status: 'none', lockedUntil: null });
  navStore.setState({ stack: [{ name: 'section', section: 'home' }], categoryId: null, search: '', openedFromNav: false });
  playbackSettings.setState({ audioDecoder: 'device', pictureInPicture: true });
  stores.profilePrefs.setState({ prefs: {} });
  pairingDialog.setState({ open: false });
  pairedTv.setState({ tv: null });
  void SecureStore.deleteItemAsync('remote.tv');
  void SecureStore.deleteItemAsync('remote.phones');
  stores.session.setState(
    options.signedIn === false
      ? { status: 'anonymous', token: null, account: null, profiles: [], activeProfileId: null, error: null, busy: false }
      : { status: 'authenticated', token: 'tok', account, profiles: [profile], activeProfileId: 'p1', error: null, busy: false },
  );
  // A profile switch in the previous test reloads the lists; each test starts on the first revision.
  navStore.setState({ libraryRevision: 0 });
  return backend;
}

export const variant = (streamId: string, label: string, container = 'mkv') => ({
  streamId,
  label,
  quality: null,
  source: null,
  audioLanguages: [],
  audioTag: null,
  isHdr: false,
  containerExtension: container,
  categoryId: null,
  rawTitle: label,
  subtitleLanguages: [],
});

export const playback = (url: string, container = 'mkv') => ({ url, container, isLive: false, deliveryMode: 'relay' });

/** Simulates the remote's Back button (BackHandler listens to this device event). */
export function pressBack() {
  DeviceEventEmitter.emit('hardwareBackPress');
}

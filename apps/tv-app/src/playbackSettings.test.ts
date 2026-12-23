import { createPlaybackSettings, PLAYBACK_SETTINGS_KEY } from './playbackSettings';

function memory(initial?: string) {
  const items = new Map<string, string>(initial ? [[PLAYBACK_SETTINGS_KEY, initial]] : []);
  return {
    getItem: async (key: string) => items.get(key) ?? null,
    setItem: async (key: string, value: string) => void items.set(key, value),
    removeItem: async (key: string) => void items.delete(key),
  };
}

describe('playback settings', () => {
  it('has picture in picture on until it is switched off (D-256)', async () => {
    const storage = memory('{"audioDecoder":"ffmpeg"}');
    const settings = createPlaybackSettings(storage);
    await settings.getState().load();
    expect(settings.getState().pictureInPicture).toBe(true);

    await settings.getState().setPictureInPicture(false);
    const reloaded = createPlaybackSettings(storage);
    await reloaded.getState().load();
    expect(reloaded.getState()).toMatchObject({ pictureInPicture: false, audioDecoder: 'ffmpeg' });
  });
});

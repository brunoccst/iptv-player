import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Dimensions, Platform } from 'react-native';
import { appLog, resetConnectionLimit, HOLD_THRESHOLD_MS, TAP_CHAIN_MS, SCRUB_DOUBLING_MS, type PlayTarget } from '@iptv/shared';
import { pressRemote } from '../../test/remoteMock';
import { nativeState, playerState } from '../../test/tvMediaMock';
import { api, appContext, navStore, playbackSettings, stores } from '../appContext';
import { playback, pressBack, setupApp, variant } from '../../test/utils';
import { GUIDE_HIDE_MS } from './GuideOverlay';
import { RECENT_HIDE_MS } from './RecentChannelsOverlay';
import { playbackErrorText, PlayerScreen } from './PlayerScreen';

/** The account allows a second stream, for preview frames (D-180). */
const twoStreams = () => stores.session.setState((s) => ({ account: s.account && { ...s.account, maxConnections: 2 } }));

const movie: PlayTarget = { kind: 'movie', streamId: '55', container: 'mkv', title: 'Heat', subtitle: '4K' };

async function flush() {
  await act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });
}

async function progress(positionS: number, durationS: number) {
  await act(async () =>
    playerState.props?.onProgress?.({
      nativeEvent: { positionMs: positionS * 1000, durationMs: durationS * 1000, bufferedMs: 0, isLive: false },
    } as never),
  );
}

async function ready() {
  await act(async () => playerState.props?.onStatus?.({ nativeEvent: { state: 'ready', isPlaying: true } } as never));
}

/** Series "Show" with two 40-minute episodes. */
function stubShow(backend: ReturnType<typeof setupApp>) {
  backend.on('GET', '/api/catalog/series/s1', {
    body: {
      summary: {
        id: 's1',
        name: 'Show',
        categoryId: null,
        posterUrl: null,
        rating: null,
        plot: null,
        genre: null,
        releaseDate: null,
        lastModifiedAt: null,
      },
      cast: null,
      director: null,
      backdropUrls: [],
      trailerYoutubeId: null,
      seasons: [
        {
          number: 1,
          name: 'Season 1',
          coverUrl: null,
          episodes: [
            {
              id: 'e1',
              seasonNumber: 1,
              episodeNumber: 1,
              title: 'Pilot',
              plot: null,
              durationSeconds: 2400,
              stillUrl: null,
              containerExtension: 'mp4',
            },
            {
              id: 'e2',
              seasonNumber: 1,
              episodeNumber: 2,
              title: 'Second',
              plot: null,
              durationSeconds: 2400,
              stillUrl: null,
              containerExtension: 'mp4',
            },
          ],
        },
      ],
    },
  });
}

/** A one-finger slide on the player screen from (x0, y0) through `points`, then lifted (PanResponder's touch history). */
async function slide(x0: number, y0: number, points: [number, number][]) {
  const handlers = screen.getByTestId('player-screen').props;
  let previous: [number, number, number] = [x0, y0, 1];
  const event = (x: number, y: number, t: number) => {
    const [px, py, pt] = previous;
    previous = [x, y, t];
    return {
      nativeEvent: { touches: [{}], changedTouches: [{}], pageX: x, pageY: y, locationX: x, locationY: y, timestamp: t },
      touchHistory: {
        numberActiveTouches: 1,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: t,
        touchBank: [
          {
            touchActive: true,
            startPageX: x0,
            startPageY: y0,
            startTimeStamp: 1,
            currentPageX: x,
            currentPageY: y,
            currentTimeStamp: t,
            previousPageX: px,
            previousPageY: py,
            previousTimeStamp: pt,
          },
        ],
      },
    };
  };
  await act(async () => handlers.onStartShouldSetResponderCapture(event(x0, y0, 1)));
  let granted = false;
  let t = 1;
  for (const [x, y] of points) {
    t += 16;
    const move = event(x, y, t);
    await act(async () => {
      if (granted) handlers.onResponderMove(move);
      else if (handlers.onMoveShouldSetResponderCapture(move)) {
        granted = true;
        handlers.onResponderGrant(move);
      }
    });
  }
  await act(async () => {
    if (granted) handlers.onResponderRelease(event(previous[0], previous[1], t + 16));
  });
  return granted;
}

describe('PlayerScreen', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('plays the original MKV via the relay (ExoPlayer) and falls back to HLS on a player error', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', ({ url }) => ({ body: playback(`http://relay/55.${url.searchParams.get('container')}`) }));

    await render(<PlayerScreen target={movie} />);
    await flush();
    expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/55.mkv', isHls: false });

    await act(async () => playerState.props?.onError?.({ nativeEvent: { message: 'decoder', code: 'X' } } as never));
    await flush();
    expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/55.m3u8', isHls: true });

    await act(async () => playerState.props?.onError?.({ nativeEvent: { message: 'Source error', code: 'X' } } as never));
    expect(await screen.findByText('Source error')).toBeTruthy();
  });

  it('TV off or the app left: paused with the place saved; live too, until Play (D-255)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', () => ({ body: playback('http://relay/55.mkv') }));
    const view = await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(600, 6000);
    const save = jest.spyOn(stores.progress.getState(), 'save').mockResolvedValue(undefined);
    await act(async () => playerState.props?.onStandby?.({ nativeEvent: {} } as never));
    expect(playerState.props?.paused).toBe(true);
    expect(save).toHaveBeenLastCalledWith('movie', '55', expect.objectContaining({ positionSeconds: 600 }));
    await view.unmount();

    backend.on('GET', '/api/playback/live/301', () => ({ body: playback('http://relay/301.ts') }));
    await render(<PlayerScreen target={{ kind: 'live', streamId: '301', container: 'ts', title: 'News' }} />);
    await flush();
    await ready();
    await act(async () => playerState.props?.onStandby?.({ nativeEvent: {} } as never));
    expect(playerState.props?.paused).toBe(true);
    await act(async () => pressRemote('playPause'));
    expect(playerState.props?.paused).toBe(false);
  });

  it("asks before playing when all the account's streams are in use, and not again while zapping (issue #242)", async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', ({ url }) => ({ body: playback(`http://relay/55.${url.searchParams.get('container')}`) }));
    resetConnectionLimit();
    const connections = jest.fn(async () => ({ active: 1, max: 1 }));
    const original = api.playback.connections;
    api.playback.connections = connections;
    try {
      const view = await render(<PlayerScreen target={movie} />);
      await flush();
      expect(screen.getByTestId('player-connection-limit')).toBeTruthy();
      expect(playerState.props?.source).toBeNull();

      await act(async () => fireEvent.press(screen.getByTestId('player-play-anyway')));
      await flush();
      expect(screen.queryByTestId('player-connection-limit')).toBeNull();
      expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/55.mkv' });

      // The provider still counts the app's own stream for a while: the next title plays without asking.
      await view.unmount();
      await render(<PlayerScreen target={{ ...movie, streamId: '55' }} />);
      await flush();
      expect(screen.queryByTestId('player-connection-limit')).toBeNull();
      expect(connections).toHaveBeenCalledTimes(1);
    } finally {
      api.playback.connections = original;
      resetConnectionLimit(false);
    }
  });

  it('logs what the provider sent instead of a video, and names "max connections" (D-074)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', ({ url }) => ({ body: playback(`http://relay/55.${url.searchParams.get('container')}`) }));
    backend.on('GET', '/55.mkv', { body: 'Error: max connections reached' });
    backend.on('GET', '/55.m3u8', { body: 'Error: max connections reached' });
    await render(<PlayerScreen target={movie} />);
    await flush();
    const notVideo = {
      message: 'Source error',
      code: 'ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED',
      detail: 'None of the available extractors',
    };
    await act(async () => playerState.props?.onError?.({ nativeEvent: notVideo } as never));
    await flush();
    await act(async () =>
      playerState.props?.onError?.({ nativeEvent: { ...notVideo, code: 'ERROR_CODE_PARSING_MANIFEST_MALFORMED' } } as never),
    );
    await flush();
    expect(await screen.findByText(/all connections of the account are in use/)).toBeTruthy();
    expect(appLog.text()).toMatch(
      /attempt 1: the provider answered HTTP 200, application\/json, .* from relay: ""Error: max connections reached""/,
    );
    expect(appLog.text()).toMatch(/attempt 2: the provider answered HTTP 200/);
  });

  it('explains a provider refusal (HTTP 401/403) in plain words', () => {
    expect(playbackErrorText('Source error', 'HTTP 401 Unauthorized from panel')).toMatch(/^Your IPTV provider refused this stream/);
    expect(playbackErrorText('Source error', 'HTTP 403 Forbidden from panel')).toContain('(HTTP 403 Forbidden from panel)');
    expect(playbackErrorText('Source error', 'HTTP 404 Not Found from panel')).toBe('Source error (HTTP 404 Not Found from panel)');
  });

  it('names the codec the device could not decode, and stops instead of retrying the same file', async () => {
    const detail =
      'MediaCodecAudioRenderer error, index=1, format=Format(2, null, video/x-matroska, audio/eac3, null, -1, en), format_supported=YES (v: Decoder failed: c2.dolby.eac3.decoder.eac3)';
    expect(playbackErrorText('Source error', detail, 'ERROR_CODE_DECODING_FAILED')).toMatch(
      /^This device could not decode the audio of this title \(Dolby Digital Plus\)/,
    );
    expect(playbackErrorText('Source error', detail, 'ERROR_CODE_DECODING_FAILED', true)).toContain('Try Playback → FFmpeg first');
    expect(playbackErrorText('Source error', 'n0: None of the available extractors', 'ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED')).toMatch(
      /^The provider did not send a playable video/,
    );

    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', ({ url }) => ({ body: playback(`http://relay/55.${url.searchParams.get('container')}`) }));
    await render(<PlayerScreen target={movie} />);
    await flush();
    await act(async () =>
      playerState.props?.onError?.({ nativeEvent: { message: 'Source error', code: 'ERROR_CODE_DECODING_FAILED', detail } } as never),
    );
    await flush();
    expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/55.mkv' });
    expect(await screen.findByText(/could not decode the audio of this title \(Dolby Digital Plus\)/)).toBeTruthy();
  });

  it('switches to FFmpeg when the device fails to decode the audio, and keeps that choice (issue #235)', async () => {
    const detail =
      'MediaCodecAudioRenderer error, index=1, format=Format(2, null, video/x-matroska, audio/eac3, null, -1, en), format_supported=YES (v: Decoder failed: c2.dolby.eac3.decoder.eac3)';
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', ({ url }) => ({ body: playback(`http://relay/55.${url.searchParams.get('container')}`) }));
    nativeState.ffmpegAudio = true;
    try {
      await render(<PlayerScreen target={movie} />);
      await flush();
      expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/55.mkv', audioDecoder: 'device' });
      const fail = () =>
        act(async () =>
          playerState.props?.onError?.({ nativeEvent: { message: 'Source error', code: 'ERROR_CODE_DECODING_FAILED', detail } } as never),
        );
      await fail();
      await flush();
      expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/55.mkv', audioDecoder: 'ffmpeg' });
      expect(playbackSettings.getState().audioDecoder).toBe('ffmpeg');
      expect(screen.queryByText(/could not decode/)).toBeNull();

      // FFmpeg failed too: the error, without suggesting FFmpeg again.
      await fail();
      expect(await screen.findByText(/could not decode the audio of this title \(Dolby Digital Plus\)/)).toBeTruthy();
      expect(screen.queryByText(/FFmpeg first/)).toBeNull();
    } finally {
      nativeState.ffmpegAudio = false;
    }
  });

  it("carries on from where the stream stopped when the provider's server stops answering, and offers Try again (D-074)", async () => {
    const timeout = {
      message: 'Source error',
      code: 'ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT',
      detail: 'java.net.SocketTimeoutException: failed to connect to cdn.example/1.2.3.4 (port 80) after 8000ms',
    };
    expect(playbackErrorText(timeout.message, timeout.detail, timeout.code)).toMatch(
      /^Your IPTV provider's server \(cdn\.example\) stopped responding\. This is a problem on the provider's side/,
    );

    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', ({ url }) => ({
      body: {
        ...playback(`http://relay/55.${url.searchParams.get('container')}`),
        alternateUrls: url.searchParams.get('container') === 'mkv' ? ['http://stream/55.mkv'] : [],
      },
    }));
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(6060, 7200);

    // Mid-movie: the other server, from 1:41:00, with a spinner that says why (not a black screen).
    await act(async () => playerState.props?.onError?.({ nativeEvent: timeout } as never));
    await flush();
    expect(playerState.props?.source).toMatchObject({ uri: 'http://stream/55.mkv', startPositionMs: 6_060_000 });
    expect(screen.getByText('The provider stopped sending the video. Reconnecting…')).toBeTruthy();

    // Then the HLS copy, still from there; when that fails too, the message and Try again.
    await act(async () => playerState.props?.onError?.({ nativeEvent: timeout } as never));
    await flush();
    expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/55.m3u8', startPositionMs: 6_060_000 });
    await act(async () => playerState.props?.onError?.({ nativeEvent: timeout } as never));
    await flush();
    expect(screen.getByText(/stopped responding/)).toBeTruthy();

    await act(async () => fireEvent.press(screen.getByTestId('player-retry')));
    await flush();
    expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/55.mkv', startPositionMs: 6_060_000 });
    expect(screen.queryByText(/stopped responding/)).toBeNull();
  });

  it('keeps the controls and clock up while loading; hides them 4 s after playback starts', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await act(async () => jest.advanceTimersByTime(10_000));
    expect(screen.getByTestId('player-time')).toBeTruthy();

    await ready();
    await progress(2, 30);
    expect(screen.getByTestId('player-time').props.children.join('')).toContain('0:02 / 0:30');
    await act(async () => jest.advanceTimersByTime(4_000));
    expect(screen.queryByTestId('player-time')).toBeNull();
  });

  it('keeps a focus anchor on screen so the remote reaches the player, except while the drawer has focusables', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();

    expect(screen.getByTestId('player-focus').props.hasTVPreferredFocus).toBe(true);
    await act(async () => pressRemote('down', 'down'));
    expect(screen.queryByTestId('player-focus')).toBeNull();
  });

  it('select pauses and resumes on key release (how Android TV reports it), not on press', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(8, 30);

    await act(async () => pressRemote('select', 'down'));
    expect(playerState.props?.paused).toBe(false);
    await act(async () => pressRemote('select', 'up'));
    expect(playerState.props?.paused).toBe(true);
    expect(screen.getByTestId('player-time')).toHaveTextContent('0:08 / 0:30');
    expect(screen.getByTestId('player-toggle').props.accessibilityLabel).toBe('Play');
    await act(async () => jest.advanceTimersByTime(10_000));
    expect(screen.getByTestId('player-time')).toBeTruthy();

    await act(async () => pressRemote('playPause', 'up'));
    expect(playerState.props?.paused).toBe(false);
  });

  it('the media keys work with the buttons or the drawer open: play, pause, ⏪/⏩, stop closes (issue #178)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    navStore.getState().push({ name: 'player', target: movie });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(100, 6000);

    // ↓ puts the focus on the buttons; the media keys still reach the player.
    await act(async () => pressRemote('down', 'up'));
    expect(screen.queryByTestId('player-focus')).toBeNull();
    await act(async () => pressRemote('pause', 'up'));
    expect(playerState.props?.paused).toBe(true);
    await act(async () => pressRemote('pause', 'up'));
    expect(playerState.props?.paused).toBe(true);
    await act(async () => pressRemote('play', 'up'));
    expect(playerState.props?.paused).toBe(false);
    await act(async () => pressRemote('playPause', 'up'));
    expect(playerState.props?.paused).toBe(true);
    await act(async () => pressRemote('playPause', 'up'));
    expect(playerState.props?.paused).toBe(false);
    await act(async () => pressRemote('fastForward', 'up'));
    await act(async () => jest.advanceTimersByTime(TAP_CHAIN_MS));
    expect(playerState.seeks).toEqual([110_000]);

    await fireEvent.press(screen.getByTestId('player-audio'));
    expect(screen.getByTestId('quick-drawer')).toBeTruthy();
    await act(async () => pressRemote('rewind', 'up'));
    await act(async () => jest.advanceTimersByTime(TAP_CHAIN_MS));
    expect(playerState.seeks).toEqual([110_000, 100_000]);

    await act(async () => pressRemote('stop', 'up'));
    expect(navStore.getState().stack.at(-1)?.name).not.toBe('player');
  });

  it('colour keys: Red puts the title on My List with a notice, Green opens audio and subtitles (D-154)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    const toggle = jest.fn(async () => undefined);
    stores.watchlist.setState({ toggle });
    const heat: PlayTarget = { ...movie, masterId: 'm9', posterUrl: 'http://img/heat.jpg' };
    await render(<PlayerScreen target={heat} />);
    await flush();
    await ready();

    await act(async () => pressRemote('red', 'up'));
    expect(toggle).toHaveBeenCalledWith('movies', { id: 'm9', title: 'Heat', year: null, posterUrl: 'http://img/heat.jpg' });
    expect(screen.getByTestId('player-notice')).toHaveTextContent('Added to My List');

    await act(async () => pressRemote('green', 'up'));
    expect(screen.getByTestId('quick-drawer')).toBeTruthy();
  });

  it('headphones disconnected: the player paused itself, so the screen shows Play and Play resumes (#83)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    expect(playerState.props?.paused).toBe(false);

    await act(async () =>
      playerState.props?.onStatus?.({ nativeEvent: { state: 'ready', isPlaying: false, pausedByAudioOutput: true } } as never),
    );
    expect(playerState.props?.paused).toBe(true);
    expect(screen.getByTestId('player-toggle').props.accessibilityLabel).toBe('Play');

    await fireEvent.press(screen.getByTestId('player-toggle'));
    expect(playerState.props?.paused).toBe(false);
  });

  it('tap ←/→ skips 10 s with a flash; holding scrubs with acceleration and seeks once on release', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(100, 6000);

    await act(async () => pressRemote('right', 'down'));
    await act(async () => pressRemote('right', 'up'));
    expect(playerState.seeks).toEqual([110_000]);
    expect(screen.getByTestId('tap-flash-forward')).toBeTruthy();

    await act(async () => pressRemote('left', 'down'));
    await act(async () => jest.advanceTimersByTime(HOLD_THRESHOLD_MS + SCRUB_DOUBLING_MS * 2));
    expect(screen.getByTestId('scrub-bar')).toBeTruthy();
    expect(screen.getByText('×4')).toBeTruthy();
    expect(playerState.seeks).toHaveLength(1);
    await act(async () => pressRemote('left', 'up'));
    expect(playerState.seeks).toHaveLength(2);
    expect(playerState.seeks[1]).toBeLessThan(110_000 - 30_000);
    expect(screen.queryByTestId('scrub-bar')).toBeNull();
  });

  it('presses in a row go faster, release-only arrows and ⏩ too: the bar previews, the video jumps once (issue #121)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(100, 6000);

    // Remotes that report arrows only on release: no hold, so each press counts.
    for (let i = 0; i < 4; i++) {
      await act(async () => pressRemote('right', 'up'));
      await act(async () => jest.advanceTimersByTime(300));
    }
    expect(playerState.seeks).toEqual([110_000]);
    expect(screen.getByTestId('scrub-bar')).toBeTruthy();
    expect(screen.getByTestId('scrub-step')).toHaveTextContent('+2:00');
    await act(async () => pressRemote('fastForward', 'down'));
    expect(screen.getByTestId('scrub-step')).toHaveTextContent('+5:00');
    await act(async () => jest.advanceTimersByTime(TAP_CHAIN_MS));
    // 110 + 30 + 60 + 120 + 300 (D-128)
    expect(playerState.seeks).toEqual([110_000, 620_000]);
    expect(screen.queryByTestId('scrub-bar')).toBeNull();
  });

  it('the ±10 s buttons skip further when pressed in a row: 10 s, 30 s, 1 min (D-128)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(1000, 6000);

    const forward = () => fireEvent.press(screen.getByLabelText('Forward 10 seconds'));
    await act(async () => forward());
    await act(async () => jest.advanceTimersByTime(300));
    await act(async () => forward());
    await act(async () => jest.advanceTimersByTime(300));
    await act(async () => forward());
    expect(playerState.seeks).toEqual([1_010_000, 1_040_000, 1_100_000]);
    expect(screen.getByTestId('tap-flash-seconds')).toHaveTextContent('+1:00');
    await act(async () => jest.advanceTimersByTime(300));
    // The other way starts again at 10 s; so does a pause.
    await act(async () => fireEvent.press(screen.getByLabelText('Back 10 seconds')));
    await act(async () => jest.advanceTimersByTime(TAP_CHAIN_MS));
    await act(async () => fireEvent.press(screen.getByLabelText('Back 10 seconds')));
    expect(playerState.seeks.slice(3)).toEqual([1_090_000, 1_080_000]);
    expect(screen.getByTestId('tap-flash-seconds')).toHaveTextContent('−10');
  });

  it('a release-only → (what the emulator reports) still skips 10 s; a release-only ↓ opens the drawer', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(6, 30);

    await act(async () => pressRemote('right', 'up'));
    expect(playerState.seeks).toEqual([16_000]);
    await act(async () => pressRemote('down', 'up'));
    expect(screen.getByTestId('quick-drawer')).toBeTruthy();
  });

  it('↑/↓ opens the quick drawer; Back closes it before leaving the player', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await act(async () =>
      playerState.props?.onTracks?.({
        nativeEvent: {
          tracks: [
            { type: 'audio', groupIndex: 0, trackIndex: 0, label: 'English', language: 'en', selected: true },
            { type: 'audio', groupIndex: 1, trackIndex: 0, label: 'Español', language: 'es', selected: false },
          ],
        },
      } as never),
    );

    await act(async () => pressRemote('down', 'down'));
    expect(screen.getByTestId('quick-drawer')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Español'));
    expect(playerState.trackSelections).toEqual(['audio:1:0']);

    await act(async () => pressBack());
    expect(screen.queryByTestId('quick-drawer')).toBeNull();
  });

  it('TV: ↓ puts the focus on the on-screen buttons; the D-pad moves between them; Back returns to the video (D-077)', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    expect(screen.getByTestId('player-toggle').props.focusable).toBe(false);

    await act(async () => pressRemote('down', 'down'));
    expect(screen.queryByTestId('quick-drawer')).toBeNull();
    expect(screen.queryByTestId('player-focus')).toBeNull();
    expect(screen.getByTestId('player-toggle').props).toMatchObject({ focusable: true, hasTVPreferredFocus: true });
    expect(screen.getByTestId('player-back').props.focusable).toBe(true);
    // On the buttons, ←/→ move the focus (native), not the video; Select presses the focused button.
    await act(async () => pressRemote('right', 'down'));
    await act(async () => pressRemote('right', 'up'));
    expect(playerState.seeks).toEqual([]);
    await fireEvent.press(screen.getByTestId('player-audio'));
    expect(screen.getByTestId('quick-drawer')).toBeTruthy();
    await act(async () => pressBack());

    // Back from the buttons returns to the video: the focus anchor is back, the buttons leave D-pad focus.
    await act(async () => pressRemote('down', 'down'));
    expect(screen.getByTestId('player-toggle').props.focusable).toBe(true);
    await act(async () => pressBack());
    expect(screen.getByTestId('player-focus')).toBeTruthy();
    expect(screen.getByTestId('player-toggle').props.focusable).toBe(false);

    // ↑ opens the same buttons with Back at the top left focused, not the drawer (D-077).
    await act(async () => pressRemote('up', 'down'));
    expect(screen.queryByTestId('quick-drawer')).toBeNull();
    expect(screen.getByTestId('player-back').props).toMatchObject({ focusable: true, hasTVPreferredFocus: true });
    expect(screen.getByTestId('player-toggle').props).toMatchObject({ focusable: true, hasTVPreferredFocus: false });
    await act(async () => pressBack());
    expect(screen.getByTestId('player-focus')).toBeTruthy();
    jest.restoreAllMocks();
  });

  it('TV: the progress bar takes the focus; ←/→ on it move a preview with a frame, the video jumps after (D-179, D-180)', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const backend = setupApp();
    twoStreams();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(1000, 6000);
    expect(screen.getByTestId('player-timeline').props.focusable).toBe(false);

    await act(async () => pressRemote('down', 'down'));
    expect(screen.getByTestId('player-timeline').props.focusable).toBe(true);
    // Not focused yet: ←/→ move the focus between the buttons.
    await act(async () => pressRemote('right', 'down'));
    await act(async () => pressRemote('right', 'up'));
    expect(playerState.seeks).toEqual([]);

    await act(async () => fireEvent(screen.getByTestId('player-timeline'), 'focus'));
    expect(screen.getByTestId('player-timeline-time')).toHaveTextContent('16:40');
    const tap = async (key: 'left' | 'right') => {
      await act(async () => pressRemote(key, 'down'));
      await act(async () => pressRemote(key, 'up'));
      await act(async () => jest.advanceTimersByTime(200));
    };
    // Presses in a row move the preview 10 s, 30 s, 1 min; the frame of each position is asked for; the video waits.
    await tap('right');
    await tap('right');
    await tap('right');
    expect(playerState.seeks).toEqual([]);
    expect(screen.getByTestId('player-timeline-time')).toHaveTextContent('18:20');
    expect(nativeState.calls.filter((call) => call.startsWith('preview:'))).toEqual([
      'preview:http://relay/55.mkv@1010000',
      'preview:http://relay/55.mkv@1040000',
      'preview:http://relay/55.mkv@1100000',
    ]);
    expect(screen.getByTestId('player-preview-frame')).toBeTruthy();
    // A second after the last press the video jumps there; the preview and its connection go.
    await act(async () => jest.advanceTimersByTime(TAP_CHAIN_MS));
    expect(playerState.seeks).toEqual([1_100_000]);
    expect(screen.queryByTestId('player-preview-frame')).toBeNull();
    expect(nativeState.calls).toContain('preview-release');

    // Select jumps at once; the other way starts again at 10 s.
    await tap('left');
    await act(async () => fireEvent.press(screen.getByTestId('player-timeline')));
    expect(playerState.seeks.slice(1)).toEqual([1_090_000]);

    // Held: Android repeats key-down; the preview moves again every 300 ms, not on every repeat.
    await act(async () => jest.advanceTimersByTime(1000));
    await act(async () => pressRemote('left', 'down'));
    await act(async () => jest.advanceTimersByTime(100));
    await act(async () => pressRemote('left', 'down'));
    await act(async () => jest.advanceTimersByTime(250));
    await act(async () => pressRemote('left', 'down'));
    await act(async () => pressRemote('left', 'up'));
    expect(screen.getByTestId('player-timeline-time')).toHaveTextContent('17:30');

    // Leaving the bar jumps to the preview; ←/→ move the focus again.
    await act(async () => fireEvent(screen.getByTestId('player-timeline'), 'blur'));
    expect(playerState.seeks.slice(2)).toEqual([1_050_000]);
    await tap('right');
    expect(playerState.seeks).toHaveLength(3);
    expect(screen.queryByTestId('player-timeline-time')).toBeNull();
    jest.restoreAllMocks();
  });

  it('phone: dragging the timeline shows preview frames, only with a stream to spare (D-180)', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(false);
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(1000, 6000);
    const timeline = screen.getByTestId('player-timeline');
    await act(async () =>
      timeline.props.onLayout({ nativeEvent: { layout: { width: 600 } }, currentTarget: { measure: () => undefined } }),
    );
    const drag = async () => {
      await act(async () =>
        timeline.props.onResponderGrant({ nativeEvent: { locationX: 300, touches: [] }, touchHistory: { touchBank: [] } }),
      );
      await flush();
    };
    // The account allows one stream: the player's. No preview.
    await drag();
    expect(nativeState.calls.some((call) => call.startsWith('preview:'))).toBe(false);
    expect(screen.queryByTestId('player-preview-frame')).toBeNull();

    await act(async () => twoStreams());
    await drag();
    expect(nativeState.calls).toContain('preview:http://relay/55.mkv@3000000');
    expect(screen.getByTestId('player-preview-frame')).toBeTruthy();
    jest.restoreAllMocks();
  });

  it('episodes: previous/next episode buttons around ±10 s; "from the beginning" seeks to 0 (D-077)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/episode/e1', { body: playback('http://relay/e1.mp4', 'mp4') });
    backend.on('GET', '/api/playback/episode/e2', { body: playback('http://relay/e2.mp4', 'mp4') });
    stubShow(backend);
    const first: PlayTarget = { kind: 'episode', streamId: 'e1', container: 'mp4', title: 'Show', seriesId: 's1' };
    navStore.getState().push({ name: 'player', target: first });
    await render(<PlayerScreen target={first} />);
    await flush();
    await flush();
    await ready();
    await progress(600, 2400);

    // First episode: no previous one; the next one follows the +10 s button.
    expect(screen.queryByTestId('player-previous')).toBeNull();
    expect(screen.getByLabelText('Next episode: S01:E02')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('player-restart'));
    expect(playerState.seeks).toEqual([0]);
    await fireEvent.press(screen.getByTestId('player-next'));
    expect(navStore.getState().stack.at(-1)).toMatchObject({ name: 'player', target: { streamId: 'e2', seriesId: 's1' } });
  });

  it('the episodes button opens the drawer on Episodes; the audio button on Audio', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/episode/e1', { body: playback('http://relay/e1.mp4', 'mp4') });
    stubShow(backend);
    const first: PlayTarget = { kind: 'episode', streamId: 'e1', container: 'mp4', title: 'Show', seriesId: 's1' };
    await render(<PlayerScreen target={first} />);
    await flush();
    await flush();
    await ready();

    await fireEvent.press(screen.getByTestId('player-episodes'));
    expect(screen.getByTestId('quick-drawer')).toBeTruthy();
    expect(screen.getByText('S01:E02 · Second')).toBeTruthy();
    expect(screen.queryByText('Default audio')).toBeNull();
    await act(async () => pressBack());

    await fireEvent.press(screen.getByTestId('player-audio'));
    expect(screen.getByText('Default audio')).toBeTruthy();
    expect(screen.queryByText('S01:E02 · Second')).toBeNull();
    await act(async () => pressBack());

    // Audio, Subtitles, Episodes on the bar, in the drawer's order, each opening its tab (D-077).
    const bar = screen.getAllByRole('button').map((button) => button.props.testID);
    expect(bar.filter((id) => ['player-audio', 'player-subtitles', 'player-episodes'].includes(id))).toEqual([
      'player-audio',
      'player-subtitles',
      'player-episodes',
    ]);
    await fireEvent.press(screen.getByTestId('player-subtitles'));
    expect(screen.getByLabelText('✓ Off')).toBeTruthy();
    expect(screen.queryByText('Default audio')).toBeNull();
    await act(async () => pressBack());

    // A lone track with no name of its own is "Default": its language tag is often wrong (D-090).
    const en = { type: 'audio', groupIndex: 0, trackIndex: 0, label: 'en', language: 'en', selected: true };
    await act(async () => playerState.props?.onTracks?.({ nativeEvent: { tracks: [en] } } as never));
    await fireEvent.press(screen.getByTestId('player-audio'));
    expect(screen.getByLabelText('✓ Default')).toBeTruthy();
    await act(async () => pressBack());

    // Several tracks with only their codes ("en") show the languages' names (D-090).
    const pt = { type: 'audio', groupIndex: 1, trackIndex: 0, label: 'pt', language: 'pt', selected: false };
    await act(async () => playerState.props?.onTracks?.({ nativeEvent: { tracks: [en, pt] } } as never));
    await fireEvent.press(screen.getByTestId('player-audio'));
    expect(screen.getByLabelText('✓ English')).toBeTruthy();
    expect(screen.getByLabelText('Portuguese')).toBeTruthy();
  });

  it('subtitles and audio picked in one title are what the next titles start with, matched by language (D-087)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/episode/e1', { body: playback('http://relay/e1.mp4', 'mp4') });
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    stubShow(backend);
    const tracksEvent = (tracks: object[]) => act(async () => playerState.props?.onTracks?.({ nativeEvent: { tracks } } as never));
    const episode: PlayTarget = { kind: 'episode', streamId: 'e1', container: 'mp4', title: 'Show', seriesId: 's1', masterId: 'show-m' };
    const view = await render(<PlayerScreen target={episode} />);
    await flush();
    await tracksEvent([
      { type: 'audio', groupIndex: 0, trackIndex: 0, label: 'Deutsch', language: 'de', selected: true },
      { type: 'audio', groupIndex: 1, trackIndex: 0, label: 'English', language: 'en', selected: false },
      { type: 'text', groupIndex: 2, trackIndex: 0, label: 'English', language: 'en', selected: false },
      { type: 'text', groupIndex: 3, trackIndex: 0, label: 'Português', language: 'pt', selected: false },
    ]);
    // Nothing chosen yet: the player's defaults stay.
    expect(playerState.trackSelections).toEqual([]);
    await act(async () => pressRemote('down', 'down'));
    await fireEvent.press(screen.getByLabelText('English'));
    await fireEvent.press(screen.getByText('Subtitles'));
    await fireEvent.press(screen.getByLabelText('Português'));
    expect(playerState.trackSelections).toEqual(['audio:1:0', 'text:3:0']);
    expect(stores.profilePrefs.getState().prefs.p1?.playback).toEqual({
      audio: { language: 'en', label: 'English' },
      subtitles: { language: 'pt', label: 'Português' },
    });

    // A movie (its tracks in another order): the same languages are selected by themselves, once.
    playerState.trackSelections.length = 0;
    await view.rerender(<PlayerScreen target={movie} />);
    await flush();
    const movieTracks = [
      { type: 'audio', groupIndex: 0, trackIndex: 0, label: 'English', language: 'en', selected: false },
      { type: 'audio', groupIndex: 0, trackIndex: 1, label: 'Français', language: 'fr', selected: true },
      { type: 'text', groupIndex: 1, trackIndex: 0, label: 'Português', language: 'pt', selected: false },
    ];
    await tracksEvent(movieTracks);
    await tracksEvent(movieTracks);
    expect(playerState.trackSelections).toEqual(['text:1:0', 'audio:0:0']);
  });

  it('OpenSubtitles: once the stream plays, a subtitle is found, added, turned on and named for a moment (D-111)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    const find = jest
      .spyOn(appContext.subtitles, 'find')
      .mockResolvedValue({ language: 'en', label: 'English · OpenSubtitles', srt: '1\n00:00:01,000 --> 00:00:02,000\nHi\n' });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await act(async () =>
      playerState.props?.onTracks?.({
        nativeEvent: { tracks: [{ type: 'text', groupIndex: 1, trackIndex: 0, label: 'Deutsch', language: 'de', selected: false }] },
      } as never),
    );
    expect(find).not.toHaveBeenCalled();
    await ready();
    await flush();
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ streamId: '55' }), { trackLanguages: ['de'], year: null });
    expect(playerState.subtitles).toEqual([
      { text: '1\n00:00:01,000 --> 00:00:02,000\nHi\n', language: 'en', label: 'English · OpenSubtitles' },
    ]);
    expect(screen.getByTestId('player-notice')).toHaveTextContent('Subtitles: English · OpenSubtitles');
    // Once per stream, and the notice goes away.
    await ready();
    await flush();
    expect(find).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(4000));
    expect(screen.queryByTestId('player-notice')).toBeNull();
    find.mockRestore();
  });

  it('OpenSubtitles: says why when there is no subtitle, and adds none (D-111)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    const find = jest
      .spyOn(appContext.subtitles, 'find')
      .mockResolvedValue({ message: 'OpenSubtitles: the daily download limit is reached.' });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await flush();
    expect(screen.getByTestId('player-notice')).toHaveTextContent('OpenSubtitles: the daily download limit is reached.');
    expect(playerState.subtitles).toEqual([]);
    find.mockRestore();
  });

  it('episodes: the last one has a previous-episode button only', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/episode/e2', { body: playback('http://relay/e2.mp4', 'mp4') });
    stubShow(backend);
    const second: PlayTarget = { kind: 'episode', streamId: 'e2', container: 'mp4', title: 'Show', seriesId: 's1' };
    navStore.getState().push({ name: 'player', target: second });
    await render(<PlayerScreen target={second} />);
    await flush();
    await flush();
    await ready();
    await progress(600, 2400);
    expect(screen.queryByTestId('player-next')).toBeNull();
    await fireEvent.press(screen.getByTestId('player-previous'));
    expect(navStore.getState().stack.at(-1)).toMatchObject({ name: 'player', target: { streamId: 'e1', seriesId: 's1' } });
  });

  it('movies have "from the beginning" but no episode buttons', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
    await render(<PlayerScreen target={movie} />);
    await flush();
    await ready();
    await progress(600, 5400);
    expect(screen.getByLabelText('Play from the beginning')).toBeTruthy();
    expect(screen.queryByTestId('player-previous')).toBeNull();
    expect(screen.queryByTestId('player-next')).toBeNull();
  });

  it('episodes: Skip ahead opens 30 s … 3 min, cancels on re-press or Back; next-up offers the next episode', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/episode/e1', { body: playback('http://relay/e1.mp4', 'mp4') });
    stubShow(backend);
    await render(<PlayerScreen target={{ kind: 'episode', streamId: 'e1', container: 'mp4', title: 'Show', seriesId: 's1' }} />);
    await flush();
    await flush();
    await ready();
    await progress(10, 2400);

    // Re-pressing the button cancels.
    await fireEvent.press(screen.getByTestId('skip-ahead'));
    expect(screen.getAllByText(/^(30 s|1 min|2 min|3 min)$/)).toHaveLength(4);
    await fireEvent.press(screen.getByTestId('skip-ahead'));
    expect(screen.queryByTestId('skip-ahead-30')).toBeNull();
    // Back cancels without leaving the player.
    await fireEvent.press(screen.getByTestId('skip-ahead'));
    await act(async () => pressBack());
    expect(screen.queryByTestId('skip-ahead-30')).toBeNull();
    expect(screen.getByTestId('skip-ahead')).toBeTruthy();
    expect(playerState.seeks).toEqual([]);
    // Choosing an option seeks from the current position and shows the controls with the timeline.
    await act(async () => jest.advanceTimersByTime(5000));
    expect(screen.queryByTestId('player-controls')).toBeNull();
    await fireEvent.press(screen.getByTestId('skip-ahead'));
    await fireEvent.press(screen.getByLabelText('Skip ahead 1 minute'));
    expect(playerState.seeks).toEqual([70_000]);
    expect(screen.getByTestId('player-timeline')).toBeTruthy();
    expect(screen.queryByTestId('skip-ahead-60')).toBeNull();

    await progress(2394, 2400);
    expect(await screen.findByText('Next episode in 6')).toBeTruthy();
    expect(screen.getByText('S01:E02 · Second')).toBeTruthy();
  });

  it('episodes: Skip ahead is on screen for 10 s only, 5–15 s in (D-042)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/episode/e1', { body: playback('http://relay/e1.mp4', 'mp4') });
    stubShow(backend);
    await render(<PlayerScreen target={{ kind: 'episode', streamId: 'e1', container: 'mp4', title: 'Show', seriesId: 's1' }} />);
    await flush();
    await flush();
    await ready();
    await progress(4, 2400);
    expect(screen.queryByTestId('skip-ahead')).toBeNull();
    await progress(5, 2400);
    expect(screen.getByTestId('skip-ahead')).toBeTruthy();
    await progress(14, 2400);
    expect(screen.getByTestId('skip-ahead')).toBeTruthy();
    await progress(15, 2400);
    expect(screen.queryByTestId('skip-ahead')).toBeNull();
  });

  it('TV: ←/→ between the Skip ahead options and the next-up buttons move the focus, not the video', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const backend = setupApp();
    backend.on('GET', '/api/playback/episode/e1', { body: playback('http://relay/e1.mp4', 'mp4') });
    stubShow(backend);
    await render(<PlayerScreen target={{ kind: 'episode', streamId: 'e1', container: 'mp4', title: 'Show', seriesId: 's1' }} />);
    await flush();
    await flush();
    await ready();
    await progress(5, 2400);

    // Only the Skip ahead button: ←/→ still seek.
    await act(async () => pressRemote('right'));
    expect(playerState.seeks).toEqual([15_000]);
    // Back inside the 10 s the button is up (D-042).
    await progress(8, 2400);
    // Options open: walking them with →/← never seeks; the chosen option skips exactly its amount.
    await fireEvent.press(screen.getByTestId('skip-ahead'));
    await act(async () => pressRemote('right'));
    await act(async () => pressRemote('right'));
    await act(async () => pressRemote('left'));
    expect(playerState.seeks).toEqual([15_000]);
    await fireEvent.press(screen.getByLabelText('Skip ahead 2 minutes'));
    expect(playerState.seeks).toEqual([15_000, 128_000]);

    // Next-up: Play Now / Cancel are a row too.
    await progress(2394, 2400);
    expect(await screen.findByText('Next episode in 6')).toBeTruthy();
    await act(async () => pressRemote('right'));
    expect(playerState.seeks).toEqual([15_000, 128_000]);
    jest.restoreAllMocks();
  });

  it('next-up continues in another version of the series when the playing one lacks the next episode (D-066)', async () => {
    const backend = setupApp();
    stubShow(backend);
    // "Show" has two versions: s1 (episodes 1–2, above) and s2 (German, episodes 1–3).
    backend.on('GET', '/api/library/series/show', {
      body: {
        id: 'show',
        title: 'Show',
        year: null,
        posterUrl: null,
        rating: null,
        bestQuality: null,
        variants: [variant('s1', 'ENG'), variant('s2', 'GER')],
      },
    });
    const ep = (id: string, n: number) => ({
      id,
      seasonNumber: 1,
      episodeNumber: n,
      title: `Folge ${n}`,
      plot: null,
      durationSeconds: 2400,
      stillUrl: null,
      containerExtension: 'mkv',
    });
    backend.on('GET', '/api/catalog/series/s2', {
      body: {
        summary: {
          id: 's2',
          name: 'GE - Show',
          categoryId: null,
          posterUrl: null,
          rating: null,
          plot: null,
          genre: null,
          releaseDate: null,
          lastModifiedAt: null,
        },
        cast: null,
        director: null,
        backdropUrls: [],
        trailerYoutubeId: null,
        seasons: [{ number: 1, name: 'Staffel 1', coverUrl: null, episodes: [ep('g1', 1), ep('g2', 2), ep('g3', 3)] }],
      },
    });
    backend.on('GET', '/api/playback/episode/e2', { body: playback('http://relay/e2.mp4', 'mp4') });
    const target: PlayTarget = { kind: 'episode', streamId: 'e2', container: 'mp4', title: 'Show', seriesId: 's1', masterId: 'show' };
    navStore.getState().push({ name: 'player', target });
    await render(<PlayerScreen target={target} />);
    for (let i = 0; i < 4; i++) await flush();
    await ready();
    await progress(2394, 2400);

    expect(await screen.findByText('S01:E03 · Folge 3')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('play-next'));
    expect(navStore.getState().stack.at(-1)).toMatchObject({
      name: 'player',
      target: { streamId: 'g3', seriesId: 's2', masterId: 'show', episodeNumber: 3 },
    });
  });

  it('live channels show LIVE and ignore left/right', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/playback/live/7', { body: playback('http://relay/7.m3u8', 'm3u8') });
    await render(<PlayerScreen target={{ kind: 'live', streamId: '7', container: 'm3u8', title: 'News' }} />);
    await flush();

    expect(playerState.props?.source).toMatchObject({ uri: 'http://relay/7.m3u8', isHls: true });
    expect(screen.getByText('LIVE')).toBeTruthy();
    await act(async () => pressRemote('right', 'down'));
    await act(async () => pressRemote('right', 'up'));
    expect(playerState.seeks).toEqual([]);
  });
  describe('live guide overlay (D-058)', () => {
    const news: PlayTarget = { kind: 'live', streamId: '7', container: 'm3u8', title: 'News', categoryId: '1' };
    const channel = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
      id,
      name,
      categoryId: '1',
      number: Number(id),
      logoUrl: null,
      epgChannelId: null,
      hasCatchup: false,
      ...extra,
    });
    /** A category of `count` channels (ids 1…count, News is 7 and Sports 8), and a guide that answers per channel. */
    function stubGuide(count = 10, sportsCatchup = false) {
      const backend = setupApp();
      backend.on('GET', '/api/playback/live/7', { body: playback('http://relay/7.m3u8', 'm3u8') });
      const now = Date.now();
      const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
      const named = (id: string) =>
        id === '7'
          ? channel('7', 'News')
          : id === '8'
            ? channel('8', 'Sports', sportsCatchup ? { hasCatchup: true, catchupDays: 2 } : {})
            : channel(id, `Channel ${id}`);
      const all = Array.from({ length: count }, (_, i) => named(String(i + 1)));
      const programmes: Record<string, { title: string; description: string | null; start: string; end: string }[]> = {
        '7': [{ title: 'Evening News', description: null, start: at(-10), end: at(20) }],
        '8': [
          { title: 'Morning Match', description: 'The replay.', start: at(-240), end: at(-120) },
          { title: 'Match Live', description: null, start: at(-5), end: at(25) },
          { title: 'Highlights', description: null, start: at(25), end: at(55) },
        ],
      };
      const kids = [channel('201', 'Cartoons'), channel('202', 'Puppets')].map((c) => ({ ...c, categoryId: '2' }));
      backend.on('GET', '/api/catalog/live/categories', {
        body: [
          { id: '1', name: 'News', kind: 'live' },
          { id: '2', name: 'Kids', kind: 'live' },
        ],
      });
      backend.on('GET', '/api/catalog/live/channels', ({ url }) => ({ body: url.searchParams.get('categoryId') === '2' ? kids : all }));
      backend.on('GET', '/api/epg', ({ url }) => {
        const ids = url.searchParams.get('channelIds')?.split(',') ?? all.map((c) => c.id);
        return {
          body: {
            status: 'ready',
            totalChannels: ids.length,
            from: url.searchParams.get('from'),
            to: at(150),
            updatedAt: null,
            channels: ids.map((id) => ({ channel: named(id), programmes: programmes[id] ?? [] })),
          },
        };
      });
      navStore.setState({
        stack: [
          { name: 'section', section: 'live' },
          { name: 'player', target: news },
        ],
      });
      return backend;
    }

    it('the Blue key opens the guide over the channel (D-154)', async () => {
      stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('blue', 'up'));
      await flush();
      expect(screen.getByTestId('guide-overlay')).toBeTruthy();
    });

    it('↑ opens the channel list over the playing channel; OK plays a channel, even one without a guide (D-253)', async () => {
      const backend = stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();

      expect(screen.getByTestId('guide-overlay')).toBeTruthy();
      expect(backend.calls.find((c) => c.url.pathname === '/api/catalog/live/channels')?.url.searchParams.get('categoryId')).toBe('1');
      expect(screen.getByTestId('guide-channel-7')).toHaveProp('accessibilityState', { selected: true, expanded: false });
      expect(screen.getByTestId('guide-channel-7')).toHaveProp('hasTVPreferredFocus', true);
      expect(screen.getByText('Match Live')).toBeTruthy();
      // The stream keeps playing: same source, not paused.
      expect(playerState.props).toMatchObject({ source: { uri: 'http://relay/7.m3u8' }, paused: false });

      // Channel 3 has no guide at all: OK still plays it.
      await fireEvent.press(screen.getByTestId('guide-channel-3'));
      expect(screen.queryByTestId('guide-overlay')).toBeNull();
      expect(navStore.getState().stack.at(-1)).toMatchObject({
        name: 'player',
        target: { kind: 'live', streamId: '3', title: 'Channel 3', categoryId: '1' },
      });
    });

    it('→ on a channel opens its programme; the live programme switches channel', async () => {
      stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();

      await fireEvent(screen.getByTestId('guide-channel-8'), 'focus');
      await act(async () => pressRemote('right', 'down'));
      await flush();
      expect(screen.getByTestId('guide-programme')).toBeTruthy();
      expect(screen.getByTestId('guide-channel-8')).toHaveProp('accessibilityState', { selected: false, expanded: true });
      expect(screen.getByText('Highlights')).toBeTruthy();
      expect(screen.getByText('No replay on this channel')).toBeTruthy();
      expect(navStore.getState().stack.at(-1)).toMatchObject({ target: { streamId: '7' } });

      const live = screen.getAllByTestId(/^guide-programme-/).find((row) => row.props.accessibilityLabel?.startsWith('Match Live'))!;
      expect(live).toHaveProp('hasTVPreferredFocus', true);
      await fireEvent.press(live);
      expect(screen.queryByTestId('guide-overlay')).toBeNull();
      expect(navStore.getState().stack.at(-1)).toMatchObject({
        name: 'player',
        target: { kind: 'live', streamId: '8', title: 'Sports', subtitle: 'Match Live', categoryId: '1' },
      });
    });

    it('hold OK on a channel adds it to the favorites and removes it again, without playing it (D-268)', async () => {
      jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
      stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();
      expect(screen.getByText('Hold OK: add to or remove from Favorites')).toBeTruthy();

      await fireEvent(screen.getByTestId('guide-channel-3'), 'longPress');
      await flush();
      expect(screen.getByTestId('guide-channel-3').props.accessibilityLabel).toContain('favorite');
      expect(screen.getByTestId('guide-overlay')).toBeTruthy();

      await fireEvent(screen.getByTestId('guide-channel-3'), 'longPress');
      await flush();
      expect(screen.getByTestId('guide-channel-3').props.accessibilityLabel).not.toContain('favorite');
    });

    it('← on a channel lists the categories; another category shows its channels (D-253)', async () => {
      const backend = stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();

      await fireEvent(screen.getByTestId('guide-channel-7'), 'focus');
      await act(async () => pressRemote('left', 'down'));
      await flush();
      expect(screen.getByTestId('guide-categories')).toBeTruthy();
      expect(screen.getByTestId('guide-category-1')).toHaveProp('hasTVPreferredFocus', true);

      await fireEvent.press(screen.getByTestId('guide-category-2'));
      await flush();
      expect(screen.queryByTestId('guide-categories')).toBeNull();
      expect(
        backend.calls
          .filter((c) => c.url.pathname === '/api/catalog/live/channels')
          .at(-1)
          ?.url.searchParams.get('categoryId'),
      ).toBe('2');
      expect(screen.queryByTestId('guide-channel-7')).toBeNull();
      // The first channel of the other category has the focus.
      expect(screen.getByTestId('guide-channel-201')).toHaveProp('hasTVPreferredFocus', true);
      await fireEvent.press(screen.getByTestId('guide-channel-202'));
      expect(navStore.getState().stack.at(-1)).toMatchObject({
        name: 'player',
        target: { kind: 'live', streamId: '202', title: 'Puppets', categoryId: '2' },
      });
    });

    it('Back closes the categories first, then the overlay', async () => {
      stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();
      await fireEvent(screen.getByTestId('guide-channel-8'), 'focus');
      await act(async () => pressRemote('left', 'down'));
      await flush();
      expect(screen.getByTestId('guide-categories')).toBeTruthy();
      await act(async () => pressBack());
      expect(screen.queryByTestId('guide-categories')).toBeNull();
      expect(screen.getByTestId('guide-channel-8')).toHaveProp('hasTVPreferredFocus', true);
      await act(async () => pressBack());
      expect(screen.queryByTestId('guide-overlay')).toBeNull();
    });

    it('a past programme of a channel with recordings plays again from the overlay (issue #226)', async () => {
      stubGuide(10, true);
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();
      await fireEvent(screen.getByTestId('guide-channel-8'), 'focus');
      await act(async () => pressRemote('right', 'down'));
      await flush();
      expect(screen.getByText('Replay up to 2 days back')).toBeTruthy();
      const past = screen.getAllByTestId(/^guide-programme-/).find((row) => row.props.accessibilityLabel?.startsWith('Morning Match'))!;
      expect(past.props.accessibilityLabel).toMatch(/Replay$/);
      await fireEvent(past, 'focus');
      expect(screen.getByText('The replay.')).toBeTruthy();
      await fireEvent.press(past);
      expect(screen.queryByTestId('guide-overlay')).toBeNull();
      expect(navStore.getState().stack.at(-1)).toMatchObject({
        name: 'player',
        target: { kind: 'live', streamId: '8', title: 'Morning Match', catchup: { start: expect.any(String) } },
      });
    });

    it('Back goes from a programme to the channel list, then closes', async () => {
      stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();
      // Phones and the desktop: the › button opens it.
      await fireEvent.press(screen.getByTestId('guide-open-8'));
      await flush();
      expect(screen.getByTestId('guide-programme')).toBeTruthy();
      await act(async () => pressBack());
      expect(screen.queryByTestId('guide-programme')).toBeNull();
      // The focus goes back to the channel that was open.
      expect(screen.getByTestId('guide-channel-8')).toHaveProp('hasTVPreferredFocus', true);
      await act(async () => pressBack());
      expect(screen.queryByTestId('guide-overlay')).toBeNull();
    });

    it('a channel deep in a long list is drawn and focused; only the channels around it load (issue #339)', async () => {
      const backend = stubGuide(150);
      navStore.setState({
        stack: [
          { name: 'section', section: 'live' },
          { name: 'player', target: { ...news, streamId: '120' } },
        ],
      });
      backend.on('GET', '/api/playback/live/120', { body: playback('http://relay/120.m3u8', 'm3u8') });
      await render(<PlayerScreen target={{ ...news, streamId: '120' }} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();

      expect(screen.getByTestId('guide-channel-120')).toHaveProp('hasTVPreferredFocus', true);
      // Blocks of 20: channels 81…140 (index 99…139 around index 119), nothing near the top or the end.
      expect(screen.queryByTestId('guide-channel-1')).toBeNull();
      expect(screen.queryByTestId('guide-channel-150')).toBeNull();
      expect(screen.getByTestId('guide-channel-100')).toBeTruthy();
      expect(screen.getByTestId('guide-channel-140')).toBeTruthy();
      const asked = backend.calls
        .filter((c) => c.url.pathname === '/api/epg')
        .flatMap((c) => c.url.searchParams.get('channelIds')!.split(','));
      expect(new Set(asked).size).toBe(60);

      // The focus near the top of what is drawn draws the block before it.
      await fireEvent(screen.getByTestId('guide-channel-82'), 'focus');
      await flush();
      expect(screen.getByTestId('guide-channel-61')).toBeTruthy();
    });

    it('closes after a few seconds without input, and with Back', async () => {
      stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('up', 'down'));
      await flush();
      await act(async () => jest.advanceTimersByTime(GUIDE_HIDE_MS - 500));
      await fireEvent(screen.getByTestId('guide-channel-8'), 'focus');
      await act(async () => jest.advanceTimersByTime(GUIDE_HIDE_MS - 500));
      expect(screen.getByTestId('guide-overlay')).toBeTruthy();
      await act(async () => jest.advanceTimersByTime(1000));
      expect(screen.queryByTestId('guide-overlay')).toBeNull();

      await act(async () => pressRemote('up', 'down'));
      await flush();
      expect(screen.getByTestId('guide-overlay')).toBeTruthy();
      await act(async () => pressBack());
      expect(screen.queryByTestId('guide-overlay')).toBeNull();
      expect(navStore.getState().stack.at(-1)).toMatchObject({ name: 'player' });
    });

    it('phones open it with the Guide button', async () => {
      jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(false);
      stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await fireEvent.press(screen.getByTestId('player-guide'));
      await flush();
      expect(screen.getByTestId('guide-overlay')).toBeTruthy();
      await fireEvent.press(screen.getByLabelText('Close guide'));
      expect(screen.queryByTestId('guide-overlay')).toBeNull();
      jest.restoreAllMocks();
    });

    it('↓ shows the channels watched last; Select switches back; ↓ again reaches the buttons (issue #122)', async () => {
      jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
      stubGuide();
      const profileId = stores.session.getState().activeProfileId!;
      await stores.profilePrefs.getState().update(profileId, {
        recentChannels: [{ id: '8', name: 'Sports', logoUrl: null, categoryId: '1' }],
      });
      await render(<PlayerScreen target={news} />);
      await flush();
      // Playing News made it the newest.
      expect(stores.profilePrefs.getState().prefs[profileId]?.recentChannels?.map((c) => c.id)).toEqual(['7', '8']);

      await act(async () => pressRemote('down', 'down'));
      await flush();
      expect(screen.getByTestId('recent-channels')).toBeTruthy();
      expect(screen.getByTestId('recent-channel-7')).toHaveProp('accessibilityState', { selected: true });
      // The previous channel has the focus: one Select goes back to it.
      expect(screen.getByTestId('recent-channel-8')).toHaveProp('hasTVPreferredFocus', true);

      // ↓ below the channels: the player's buttons.
      await fireEvent(screen.getByTestId('recent-channels-more'), 'focus');
      expect(screen.queryByTestId('recent-channels')).toBeNull();
      expect(screen.getByTestId('player-controls')).toBeTruthy();
      await act(async () => pressBack());

      await act(async () => pressRemote('down', 'down'));
      await flush();
      await fireEvent.press(screen.getByTestId('recent-channel-8'));
      expect(screen.queryByTestId('recent-channels')).toBeNull();
      expect(navStore.getState().stack.at(-1)).toMatchObject({
        name: 'player',
        target: { kind: 'live', streamId: '8', title: 'Sports', categoryId: '1' },
      });
      jest.restoreAllMocks();
    });

    it('the channel strip closes with ↑, with Back, and by itself', async () => {
      jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
      stubGuide();
      await render(<PlayerScreen target={news} />);
      await flush();
      await act(async () => pressRemote('down', 'down'));
      expect(screen.getByTestId('recent-channels')).toBeTruthy();
      await act(async () => pressRemote('up', 'down'));
      expect(screen.queryByTestId('recent-channels')).toBeNull();
      expect(screen.queryByTestId('guide-overlay')).toBeNull();

      await act(async () => pressRemote('down', 'down'));
      await act(async () => pressBack());
      expect(screen.queryByTestId('recent-channels')).toBeNull();

      await act(async () => pressRemote('down', 'down'));
      await act(async () => jest.advanceTimersByTime(RECENT_HIDE_MS + 100));
      expect(screen.queryByTestId('recent-channels')).toBeNull();
      jest.restoreAllMocks();
    });
  });

  describe('on a phone', () => {
    beforeEach(() => jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(false));
    afterEach(() => jest.restoreAllMocks());

    it('turns to landscape while playing and back on close', async () => {
      const lock = jest.spyOn(ScreenOrientation, 'lockAsync').mockResolvedValue();
      const unlock = jest.spyOn(ScreenOrientation, 'unlockAsync').mockResolvedValue();
      const backend = setupApp();
      backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
      const view = await render(<PlayerScreen target={movie} />);
      await flush();
      expect(lock).toHaveBeenCalledWith(ScreenOrientation.OrientationLock.LANDSCAPE);
      await view.unmount();
      expect(unlock).toHaveBeenCalled();
    });

    it('a tap still shows the controls while Skip ahead is on screen', async () => {
      const backend = setupApp();
      backend.on('GET', '/api/playback/episode/e1', { body: playback('http://relay/e1.mp4', 'mp4') });
      stubShow(backend);
      await render(<PlayerScreen target={{ kind: 'episode', streamId: 'e1', container: 'mp4', title: 'Show', seriesId: 's1' }} />);
      await flush();
      await ready();
      await progress(10, 2400);
      await act(async () => jest.advanceTimersByTime(5000));
      expect(screen.getByTestId('skip-ahead')).toBeTruthy();
      expect(screen.queryByTestId('player-controls')).toBeNull();
      await act(async () => fireEvent.press(screen.getByTestId('player-focus'), { nativeEvent: { locationX: 10 } }));
      expect(screen.getByTestId('player-timeline')).toBeTruthy();
    });

    it('a tap toggles the controls; a double tap on the right/left third seeks ±10 s', async () => {
      const backend = setupApp();
      backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
      await render(<PlayerScreen target={movie} />);
      await flush();
      await ready();
      await progress(30, 120);
      const { width } = Dimensions.get('window');
      const tap = (x: number) => fireEvent.press(screen.getByTestId('player-focus'), { nativeEvent: { locationX: x } });

      expect(screen.getByTestId('player-controls')).toBeTruthy();
      await act(async () => tap(width / 2));
      expect(screen.queryByTestId('player-controls')).toBeNull();

      await act(async () => jest.advanceTimersByTime(1000));
      await act(async () => tap(width * 0.9));
      await act(async () => jest.advanceTimersByTime(100));
      await act(async () => tap(width * 0.9));
      expect(playerState.seeks.at(-1)).toBe(40_000);
      // Controls stay as they were before the double tap (hidden).
      expect(screen.queryByTestId('player-controls')).toBeNull();
      // The "+10" circle never takes the next taps, and goes once it has faded (D-046).
      expect(screen.getByTestId('tap-flash-forward')).toHaveProp('pointerEvents', 'none');
      await act(async () => jest.advanceTimersByTime(1000));
      expect(screen.queryByTestId('tap-flash-forward')).toBeNull();

      await act(async () => jest.advanceTimersByTime(1000));
      await act(async () => tap(width * 0.1));
      await act(async () => jest.advanceTimersByTime(100));
      await act(async () => tap(width * 0.1));
      expect(playerState.seeks.at(-1)).toBe(30_000);
    });

    it('slides on the left third set the brightness, on the right third the volume; the bar goes a second after (issue #184)', async () => {
      const backend = setupApp();
      backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
      const view = await render(<PlayerScreen target={movie} />);
      await flush();
      await ready();
      await progress(30, 120);
      // With the controls gone, a bar shows only while sliding.
      await act(async () => jest.advanceTimersByTime(5000));
      expect(screen.queryByTestId('player-controls')).toBeNull();
      expect(screen.queryByTestId('level-brightness')).toBeNull();
      const { width, height } = Dimensions.get('window');
      const middle = height / 2;
      // Up by 30 % of the height: +50 %.
      expect(
        await slide(width * 0.1, middle, [
          [width * 0.1, middle - 20],
          [width * 0.1, middle - 20 - height * 0.3],
        ]),
      ).toBe(true);
      expect(nativeState.brightness).toBe(1);
      expect(screen.getByTestId('level-brightness')).toBeTruthy();
      expect(screen.getByTestId('level-percent-brightness')).toHaveTextContent('100%');
      await act(async () => jest.advanceTimersByTime(900));
      expect(screen.getByTestId('level-brightness')).toBeTruthy();
      await act(async () => jest.advanceTimersByTime(200));
      expect(screen.queryByTestId('level-brightness')).toBeNull();

      // Down by 12 % of the height: 5/15 − 20 % → 2/15 (the volume's steps).
      await slide(width * 0.9, middle, [
        [width * 0.9, middle + 20],
        [width * 0.9, middle + 20 + height * 0.12],
      ]);
      expect(nativeState.volumeStep).toBe(2);
      expect(screen.getByTestId('level-percent-volume')).toHaveTextContent('13%');
      expect(playerState.seeks).toEqual([]);

      // Not in the middle, not sideways, not from the screen's top edge.
      expect(await slide(width / 2, middle, [[width / 2, middle - 100]])).toBe(false);
      expect(await slide(width * 0.1, middle, [[width * 0.1 + 100, middle - 30]])).toBe(false);
      expect(await slide(width * 0.9, 5, [[width * 0.9, 100]])).toBe(false);

      // The system's brightness comes back when the player closes; the next player starts with the chosen one.
      await view.unmount();
      expect(nativeState.brightness).toBe(-1);
      await render(<PlayerScreen target={movie} />);
      await flush();
      expect(nativeState.brightness).toBe(1);
    });

    it('both level bars show with the controls, so the sides that slide are always visible', async () => {
      const backend = setupApp();
      backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
      await render(<PlayerScreen target={movie} />);
      await flush();
      await ready();
      await progress(30, 120);
      expect(screen.getByTestId('player-controls')).toBeTruthy();
      expect(screen.getByTestId('level-brightness')).toBeTruthy();
      expect(screen.getByTestId('level-volume')).toBeTruthy();
      await act(async () => fireEvent.press(screen.getByTestId('player-subtitles')));
      expect(screen.queryByTestId('level-volume')).toBeNull();
    });

    it('the Audio/Subtitles drawer has a back arrow, and a tap beside it closes it too', async () => {
      const backend = setupApp();
      backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
      await render(<PlayerScreen target={movie} />);
      await flush();
      await ready();
      await act(async () => fireEvent.press(screen.getByTestId('player-subtitles')));
      expect(screen.getByTestId('quick-drawer')).toBeTruthy();
      await act(async () => fireEvent.press(screen.getByTestId('quick-drawer-back')));
      expect(screen.queryByTestId('quick-drawer')).toBeNull();
      await act(async () => fireEvent.press(screen.getByTestId('player-audio')));
      await act(async () => fireEvent.press(screen.getByTestId('quick-drawer-backdrop')));
      expect(screen.queryByTestId('quick-drawer')).toBeNull();
    });

    it('the controls have a big play/pause in the middle that does what the one at the bottom does', async () => {
      const backend = setupApp();
      backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
      await render(<PlayerScreen target={movie} />);
      await flush();
      await ready();
      expect(screen.getByTestId('player-center-toggle').props.accessibilityLabel).toBe('Pause');
      await act(async () => fireEvent.press(screen.getByTestId('player-center-toggle')));
      expect(playerState.props?.paused).toBe(true);
      expect(screen.getByTestId('player-center-toggle').props.accessibilityLabel).toBe('Play');
      expect(screen.getByTestId('player-toggle').props.accessibilityLabel).toBe('Play');
      await act(async () => fireEvent.press(screen.getByTestId('player-center-toggle')));
      expect(playerState.props?.paused).toBe(false);
      // Not over the drawer.
      await act(async () => fireEvent.press(screen.getByTestId('player-audio')));
      expect(screen.queryByTestId('player-center-toggle')).toBeNull();
    });

    it('the Episodes panel shows one season, the one playing first; the episode playing is read-only', async () => {
      const backend = setupApp();
      const ep = (id: string, season: number, n: number) => ({
        id,
        seasonNumber: season,
        episodeNumber: n,
        title: `Episode ${id}`,
        plot: null,
        durationSeconds: 2400,
        stillUrl: null,
        containerExtension: 'mp4',
      });
      backend.on('GET', '/api/catalog/series/s9', {
        body: {
          summary: {
            id: 's9',
            name: 'Show',
            categoryId: null,
            posterUrl: null,
            rating: null,
            plot: null,
            genre: null,
            releaseDate: null,
            lastModifiedAt: null,
          },
          cast: null,
          director: null,
          backdropUrls: [],
          trailerYoutubeId: null,
          seasons: [
            { number: 1, name: 'Season 1', coverUrl: null, episodes: [ep('a1', 1, 1), ep('a2', 1, 2)] },
            { number: 2, name: 'Season 2', coverUrl: null, episodes: [ep('b1', 2, 1), ep('b2', 2, 2)] },
          ],
        },
      });
      backend.on('GET', '/api/playback/episode/b1', { body: playback('http://relay/b1.mp4', 'mp4') });
      const target: PlayTarget = { kind: 'episode', streamId: 'b1', container: 'mp4', title: 'Show', seriesId: 's9' };
      navStore.getState().push({ name: 'player', target });
      await render(<PlayerScreen target={target} />);
      await flush();
      await flush();
      await ready();

      await act(async () => fireEvent.press(screen.getByTestId('player-episodes')));
      expect(screen.getByTestId('quick-drawer-season')).toBeTruthy();
      expect(screen.getByText('Season 2')).toBeTruthy();
      expect(screen.queryByText('S01:E01 · Episode a1')).toBeNull();
      const current = screen.getByTestId('quick-drawer-current-episode');
      expect(current.props.accessibilityState).toMatchObject({ disabled: true });
      expect(screen.getByText('▶ S02:E01 · Episode b1')).toBeTruthy();
      await act(async () => fireEvent.press(current));
      expect(navStore.getState().stack.at(-1)).toMatchObject({ target: { streamId: 'b1' } });

      // Another season through the drop-down.
      await act(async () => fireEvent.press(screen.getByTestId('quick-drawer-season')));
      await act(async () => fireEvent.press(screen.getByText('Season 1')));
      expect(screen.getByText('S01:E02 · Episode a2')).toBeTruthy();
      expect(screen.queryByText('S02:E02 · Episode b2')).toBeNull();
      await act(async () => fireEvent.press(screen.getByText('S01:E02 · Episode a2')));
      expect(navStore.getState().stack.at(-1)).toMatchObject({ name: 'player', target: { streamId: 'a2' } });
    });

    it('live: a swipe up in the middle opens the guide, on the sides it sets brightness or volume (D-046)', async () => {
      const backend = setupApp();
      backend.on('GET', '/api/playback/live/7', { body: playback('http://relay/7.m3u8', 'm3u8') });
      backend.on('GET', '/api/epg', { body: { status: 'ready', totalChannels: 0, from: null, to: null, updatedAt: null, channels: [] } });
      await render(<PlayerScreen target={{ kind: 'live', streamId: '7', container: 'm3u8', title: 'News', categoryId: '1' }} />);
      await flush();
      const { width, height } = Dimensions.get('window');
      await slide(width * 0.9, height / 2, [
        [width * 0.9, height / 2 - 20],
        [width * 0.9, height / 2 - 120],
      ]);
      expect(screen.queryByTestId('guide-overlay')).toBeNull();
      expect(nativeState.volumeStep).toBeGreaterThan(5);
      await slide(width / 2, height / 2, [[width / 2, height / 2 - 60]]);
      await flush();
      expect(screen.getByTestId('guide-overlay')).toBeTruthy();
    });

    it('more quick taps on the same side skip further: 10 s, 30 s, 1 min (D-128)', async () => {
      const backend = setupApp();
      backend.on('GET', '/api/playback/movie/55', { body: playback('http://relay/55.mkv') });
      await render(<PlayerScreen target={movie} />);
      await flush();
      await ready();
      await progress(100, 6000);
      const { width } = Dimensions.get('window');
      const tap = (x: number) => fireEvent.press(screen.getByTestId('player-focus'), { nativeEvent: { locationX: x } });

      await act(async () => tap(width * 0.9));
      for (let i = 0; i < 3; i++) {
        await act(async () => jest.advanceTimersByTime(200));
        await act(async () => tap(width * 0.9));
      }
      expect(playerState.seeks).toEqual([110_000, 140_000, 200_000]);
      expect(screen.getByTestId('tap-flash-seconds')).toHaveTextContent('+1:00');
    });
  });
});

import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import { AppState, Dimensions, Platform, StatusBar, StyleSheet, type AppStateStatus } from 'react-native';
import { ScreenHostProvider, useScreenHost, type ScreenHost } from '@iptv/screens';
import { createFlag } from '../../../packages/screens/src/ui/flag';
import { Trailer } from '../../../packages/screens/src/ui/Trailer';
import { TrailerButton } from '../../../packages/screens/src/ui/TrailerButton';
import { navStore } from './appContext';
import { nativeState, TrailerView, trailerView } from '../test/tvMediaMock';
import { setupApp, variant } from '../test/utils';
import { App } from './App';

const movie = { id: 'm1', title: 'Big Test Movie', year: 2020, posterUrl: null, rating: 8, bestQuality: '4K' };

/** Home with one featured movie that has a trailer, four seconds after it showed. */
async function openHome() {
  const backend = setupApp();
  backend.on('GET', '/api/library/movies', { body: { total: 1, items: [{ ...movie, variantCount: 1 }] } });
  backend.on('GET', '/api/library/series', { body: { total: 0, items: [] } });
  backend.on('GET', '/api/library/movies/m1', { body: { ...movie, variants: [variant('101', '4K')] } });
  backend.on('GET', '/api/catalog/movies/categories', { body: [] });
  backend.on('GET', '/api/catalog/series/categories', { body: [] });
  backend.on('GET', '/api/catalog/live/categories', { body: [] });
  backend.on('GET', '/api/catalog/movies/101', { body: { summary: {}, backdropUrls: [], trailerYoutubeId: 'dQw4w9WgXcQ' } });
  await render(<App />);
  await wait(0);
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

const tell = (state: string) => act(() => trailerView.props?.onTrailerState?.({ nativeEvent: { state } }));
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

/** The trailer alone, with the app's side of it made up. */
async function showTrailer({ covered = false, allowed = true } = {}) {
  const away = createFlag();
  const host = { trailer: { View: TrailerView, allowed: () => allowed, useCovered: () => covered } } as unknown as ScreenHost;
  await render(
    <ScreenHostProvider value={host}>
      <Trailer youtubeId="dQw4w9WgXcQ" title="Big Test Movie" away={away} />
    </ScreenHostProvider>,
  );
  return away;
}

/** A boolean: a failed match on the element would print the whole app, which takes forever. */
const shown = () => screen.queryByTestId('trailer', { includeHiddenElements: true }) !== null;

describe('Home trailer (D-277)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    trailerView.props = null;
  });
  afterEach(() => jest.useRealTimers());

  it('starts after 3 s and plays once', async () => {
    await showTrailer();
    await advance(2999);
    expect(shown()).toBe(false);
    await advance(1);
    expect(trailerView.props?.html).toContain("videoId: 'dQw4w9WgXcQ'");
    await tell('playing');
    await advance(60_000);
    expect(shown()).toBe(true);
    await tell('ended');
    await advance(10_000);
    expect(shown()).toBe(false);
  });

  it('gives up on one that does not start, or fails', async () => {
    await showTrailer();
    await advance(3000);
    await advance(15_000);
    await advance(10_000);
    expect(shown()).toBe(false);
  });

  it('stops when the user moves away, and starts over on the way back', async () => {
    const away = await showTrailer();
    await advance(3000);
    await tell('playing');
    await act(() => away.set(true));
    expect(shown()).toBe(false);
    await advance(10_000);
    expect(shown()).toBe(false);
    await act(() => away.set(false));
    await advance(3000);
    expect(shown()).toBe(true);
  });

  it('stops when the app is left', async () => {
    await showTrailer();
    await advance(3000);
    const added = (AppState.addEventListener as jest.Mock).mock.calls as [string, (state: AppStateStatus) => void][];
    await act(() => added.forEach(([event, listener]) => event === 'change' && listener('background')));
    expect(shown()).toBe(false);
  });

  it('does not load under details, or where the app says no (a phone on mobile data)', async () => {
    await showTrailer({ covered: true });
    await advance(5000);
    expect(shown()).toBe(false);
    await showTrailer({ allowed: false });
    await advance(5000);
    expect(shown()).toBe(false);
  });

  // Asked of the app's host: the phone's Home list does not settle under fake timers.
  it('phones load it on Wi-Fi only; the TV ignores the meter', async () => {
    const { result } = await renderHook(() => useScreenHost().trailer!);
    const isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(false);
    nativeState.metered = true;
    expect(result.current.allowed()).toBe(false);
    isTV.mockReturnValue(true);
    expect(result.current.allowed()).toBe(true);
    isTV.mockReturnValue(false);
    nativeState.metered = false;
    expect(result.current.allowed()).toBe(true);
    isTV.mockRestore();
  });
});

describe('Trailer button (D-278)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    trailerView.props = null;
  });
  afterEach(() => jest.useRealTimers());

  async function open() {
    const host = { trailer: { View: TrailerView, allowed: () => true, useCovered: () => false } } as unknown as ScreenHost;
    await render(
      <ScreenHostProvider value={host}>
        <TrailerButton youtubeId="dQw4w9WgXcQ" title="Big Test Movie" />
      </ScreenHostProvider>,
    );
    await fireEvent.press(screen.getByTestId('details-trailer'));
  }
  const playerShown = () => screen.queryByTestId('trailer-player', { includeHiddenElements: true }) !== null;

  it('plays with sound and controls, and closes at the end', async () => {
    await open();
    expect(trailerView.props?.html).toContain('controls: 1');
    expect(trailerView.props?.html).not.toContain('mute: 1');
    await tell('playing');
    await advance(60_000);
    expect(playerShown()).toBe(true);
    await tell('ended');
    expect(playerShown()).toBe(false);
  });

  it('TV: OK pauses and plays', async () => {
    const isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    await open();
    await fireEvent.press(screen.getByTestId('trailer-ok'));
    expect(trailerView.props?.paused).toBe(true);
    await fireEvent.press(screen.getByTestId('trailer-ok'));
    expect(trailerView.props?.paused).toBe(false);
    isTV.mockRestore();
  });

  it('says a removed one is not available, then goes back to the details', async () => {
    await open();
    await tell('failed');
    expect(screen.queryByText('This trailer is not available.') !== null).toBe(true);
    await advance(3000);
    expect(playerShown()).toBe(false);
  });

  it.each([
    // A phone upright and sideways, and a tablet sideways, whose strips beside the video are too narrow.
    ['upright', 412, 915, { width: 412, height: 231.75 }],
    ['sideways', 915, 412, { width: 732.4, height: 412 }],
    ['tablet', 1280, 800, { width: 1137.8, height: 640 }],
  ])('phones: the video is 16:9 and the close button never covers it (%s)', async (_, width, height, video) => {
    const inset = 24;
    Object.defineProperty(StatusBar, 'currentHeight', { value: inset, configurable: true });
    const setHidden = jest.spyOn(StatusBar, 'setHidden');
    await open();
    expect(setHidden).toHaveBeenLastCalledWith(true);
    await fireEvent(screen.getByTestId('trailer-player'), 'layout', { nativeEvent: { layout: { width, height } } });
    const box = StyleSheet.flatten(screen.getByTestId('trailer-video').props.style);
    expect(box.width).toBeCloseTo(video.width, 0);
    expect(box.height).toBeCloseTo(video.height, 0);
    const close = StyleSheet.flatten(screen.getByTestId('trailer-close-place').props.style);
    const beside = width - close.right - 40 >= (width + box.width) / 2;
    const above = close.top + 40 <= (height - box.height) / 2;
    expect(beside || above).toBe(true);
    // Beside: at the very top. Above: below the status bar or camera.
    // Only a video beside the button fills the height.
    if (Math.round(box.height) === height) expect(close.top).toBe(8);
    else expect(close.top).toBeGreaterThanOrEqual(inset);
    await fireEvent.press(screen.getByTestId('trailer-close'));
    expect(setHidden).toHaveBeenLastCalledWith(false);
    setHidden.mockRestore();
  });

  it('is not there without a trailer', async () => {
    await render(<TrailerButton youtubeId={null} title="x" />);
    expect(screen.queryByTestId('details-trailer') !== null).toBe(false);
  });
});

describe('Home trailer in the app (D-277)', () => {
  it('phones: turning the phone on the details keeps the trailer open (D-278)', async () => {
    const isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(false);
    const before = Dimensions.get('window');
    const turn = (width: number, height: number) =>
      act(() => Dimensions.set({ window: { ...before, width, height }, screen: { ...before, width, height } }));
    await turn(412, 915);
    await openHome();
    await act(() => navStore.getState().push({ name: 'details', section: 'movies', masterId: 'm1' }));
    await waitFor(() => expect(screen.queryByTestId('details-trailer') !== null).toBe(true), { timeout: 8000 });
    await fireEvent.press(screen.getByTestId('details-trailer'));
    const open = () => screen.queryByTestId('trailer-player', { includeHiddenElements: true }) !== null;
    expect(open()).toBe(true);
    await turn(915, 412);
    expect(screen.queryByTestId('details-split') !== null).toBe(true);
    expect(open()).toBe(true);
    await turn(412, 915);
    expect(open()).toBe(true);
    await fireEvent.press(screen.getByTestId('trailer-close', { includeHiddenElements: true }));
    expect(open()).toBe(false);
    await act(() => Dimensions.set({ window: before, screen: before }));
    isTV.mockRestore();
  });

  it('TV: stops when the focus moves to the rows or details open', async () => {
    const isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    await openHome();
    await waitFor(() => expect(shown()).toBe(true), { timeout: 8000 });
    const row = within(screen.getByTestId('row-movies-top-rated'));
    await fireEvent(row.getAllByText('Big Test Movie')[0]!, 'focus');
    expect(shown()).toBe(false);
    await fireEvent(screen.getByTestId('hero-play'), 'focus');
    await waitFor(() => expect(shown()).toBe(true), { timeout: 8000 });
    await act(() => navStore.getState().push({ name: 'details', section: 'movies', masterId: 'm1' }));
    expect(shown()).toBe(false);
    isTV.mockRestore();
  });
});

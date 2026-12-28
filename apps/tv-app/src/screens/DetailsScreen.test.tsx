import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Animated, Dimensions, Platform, StyleSheet } from 'react-native';
import { navStore, stores } from '../appContext';
import { setupApp, variant } from '../../test/utils';
import { DetailsScreen } from './DetailsScreen';

// The test renderer has no native tags: a button's `nextFocusUp`/`nextFocusDown` becomes the testID it points to.
jest.mock('react-native/Libraries/Components/TV/tagForComponentOrHandle', () => ({
  __esModule: true,
  default: (component?: { props?: { testID?: string } } | null) => component?.props?.testID,
}));

// Counts how often each icon button is drawn, by its testID (a focus move draws only the episodes it touches).
const mockIconButtonRenders = new Map<string, number>();
jest.mock('@iptv/screens/src/ui/IconButton', () => {
  const actual = jest.requireActual('@iptv/screens/src/ui/IconButton');
  return {
    IconButton: (props: { testID?: string }) => {
      if (props.testID) mockIconButtonRenders.set(props.testID, (mockIconButtonRenders.get(props.testID) ?? 0) + 1);
      return actual.IconButton(props);
    },
  };
});

async function flush() {
  await act(async () => {
    for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const episode = (id: string, seasonNumber: number, episodeNumber: number) => ({
  id,
  seasonNumber,
  episodeNumber,
  title: `${id} title`,
  plot: null as string | null,
  durationSeconds: 2400,
  stillUrl: null,
  containerExtension: 'mkv',
});
const series = (id: string, seasons: { number: number; episodes: ReturnType<typeof episode>[] }[]) => ({
  summary: {
    id,
    name: id,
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
  seasons: seasons.map((season) => ({ ...season, name: `Season ${season.number}`, coverUrl: null })),
});

describe('series details: one version, one season (D-272)', () => {
  const stub = (sfx = '') => {
    const backend = setupApp();
    backend.on('GET', '/api/library/series/show', {
      body: {
        id: 'show',
        title: 'Show',
        year: 2020,
        posterUrl: null,
        rating: null,
        bestQuality: '4K',
        variants: [variant(`en${sfx}`, 'ENG 4K'), variant(`ge${sfx}`, 'GER')],
      },
    });
    backend.on('GET', `/api/catalog/series/en${sfx}`, {
      body: series(`en${sfx}`, [
        { number: 1, episodes: [episode('en-1', 1, 1)] },
        { number: 2, episodes: [episode('en-4', 2, 1)] },
      ]),
    });
    backend.on('GET', `/api/catalog/series/ge${sfx}`, {
      body: series(`ge${sfx}`, [
        { number: 1, episodes: [episode('ge-1', 1, 1)] },
        { number: 2, episodes: [episode('ge-4', 2, 1), episode('ge-5', 2, 2)] },
      ]),
    });
    return backend;
  };
  const asked = (backend: ReturnType<typeof stub>) =>
    backend.calls.map((c) => c.url.pathname).filter((path) => path.startsWith('/api/catalog/series/'));

  it('loads only the open version and draws one season; another version loads when picked and keeps the season', async () => {
    const backend = stub();
    await render(<DetailsScreen section="series" masterId="show" />);
    await flush();
    expect(asked(backend)).toEqual(['/api/catalog/series/en']);
    expect(screen.getByText('en-1 title')).toBeTruthy();
    expect(screen.queryByText('en-4 title')).toBeNull();

    await fireEvent.press(screen.getByTestId('season-select'));
    await fireEvent.press(screen.getByLabelText('Season 2'));
    await fireEvent.press(screen.getByTestId('variant-button'));
    await fireEvent.press(screen.getByLabelText('GER'));
    await flush();
    expect(asked(backend)).toEqual(['/api/catalog/series/en', '/api/catalog/series/ge']);
    expect(screen.getByText('ge-5 title')).toBeTruthy();
    expect(screen.queryByText('ge-1 title')).toBeNull();
  });

  it('opens the version and season being watched', async () => {
    const backend = stub('-w');
    backend.on('GET', '/api/profiles/p1/progress', {
      body: [
        {
          kind: 'episode',
          itemId: 'ge-4',
          seriesId: 'ge-w',
          masterId: 'show',
          title: 'Show',
          seasonNumber: 2,
          episodeNumber: 1,
          positionSeconds: 60,
          durationSeconds: 2400,
          posterUrl: null,
          containerExtension: 'mkv',
          updatedAt: '2026-12-23T00:00:00Z',
        },
      ],
    });
    await act(async () => void (await stores.progress.getState().load('p1', { force: true })));
    await render(<DetailsScreen section="series" masterId="show" />);
    await flush();
    expect(asked(backend)).toEqual(['/api/catalog/series/ge-w']);
    expect(screen.getByText('ge-4 title')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('details-play'));
    expect(navStore.getState().stack.at(-1)).toMatchObject({ name: 'player', target: { streamId: 'ge-4', seriesId: 'ge-w', startAt: 60 } });
  });

  it('a second copy of an episode in the version is a choice in its version picker, not another row', async () => {
    const backend = stub('-c');
    backend.on('GET', '/api/catalog/series/en-c', {
      body: series('en-c', [
        {
          number: 1,
          episodes: [
            { ...episode('en-3', 1, 3), title: 'Show - S01E03 - 9:00 A.M.' },
            { ...episode('en-3b', 1, 3), title: 'Show [MULTI-SUB] - S01E03 - 9:00 A.M.' },
          ],
        },
      ]),
    });
    await render(<DetailsScreen section="series" masterId="show" />);
    await flush();
    expect(within(screen.getByTestId('episodes')).getAllByText(/S01E03/)).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('episode-en-3-version'));
    await fireEvent.press(screen.getByLabelText('ENG 4K #2'));
    await fireEvent.press(screen.getByTestId('episode-en-3b'));
    expect(navStore.getState().stack.at(-1)).toMatchObject({ name: 'player', target: { streamId: 'en-3b', seriesId: 'en-c' } });
  });

  it('TV: Up/Down go to the same button of the episode above or below, not to Play', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const backend = setupApp();
    backend.on('GET', '/api/library/series/show', {
      body: {
        id: 'show',
        title: 'Show',
        year: 2020,
        posterUrl: null,
        rating: null,
        bestQuality: null,
        variants: [variant('en-d', 'ENG'), variant('ge-d', 'GER')],
      },
    });
    // Episodes 1 and 3 are listed twice, so they have a version picker; episode 2 has none.
    const copies = (n: number) => [
      { ...episode(`en-${n}`, 1, n), title: `S01E0${n}` },
      { ...episode(`en-${n}b`, 1, n), title: `S01E0${n}` },
    ];
    backend.on('GET', '/api/catalog/series/en-d', {
      body: series('en-d', [{ number: 1, episodes: [...copies(1), episode('en-2', 1, 2), ...copies(3)] }]),
    });
    await render(<DetailsScreen section="series" masterId="show" />);
    await flush();
    // The D-pad stays in the panel in every direction: the page behind is never reached (D-069).
    expect(screen.getByTestId('details-screen').props).toMatchObject({
      trapFocusUp: true,
      trapFocusDown: true,
      trapFocusLeft: true,
      trapFocusRight: true,
    });
    // Left/Right stay in the episode's row, which no longer sends Up/Down to Play (D-069).
    let row = screen.getByTestId('episode-en-1').parent;
    while (row && row.props.trapFocusRight !== true) row = row.parent;
    expect(row?.props).toMatchObject({ trapFocusLeft: true, trapFocusRight: true });
    expect(row?.props.autoFocus).toBeFalsy();

    const up = (testID: string) => screen.getByTestId(testID).props.nextFocusUp;
    const down = (testID: string) => screen.getByTestId(testID).props.nextFocusDown;
    // "…" goes to the next episode's "…", Play to Play, both ways.
    expect(down('episode-en-1-more')).toBe('episode-en-2-more');
    expect(up('episode-en-2-more')).toBe('episode-en-1-more');
    expect(down('episode-en-1')).toBe('episode-en-2');
    expect(up('episode-en-3')).toBe('episode-en-2');
    // A version picker over an episode without one goes to its "…"; from below, "…" goes up to "…".
    expect(down('episode-en-1-version')).toBe('episode-en-2-more');
    expect(up('episode-en-3-version')).toBe('episode-en-2-more');
    expect(up('episode-en-3-more')).toBe('episode-en-2-more');
    // The first episode's Up and the last one's Down are left to the D-pad (the season choice above, nothing below).
    expect(up('episode-en-1-more')).toBeFalsy();
    expect(down('episode-en-3-more')).toBeFalsy();
    jest.restoreAllMocks();
  });
});

describe('watched episodes and series (D-081)', () => {
  it('marks episodes with the check button or by holding OK; every episode watched tags the series', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/library/series/show', {
      body: {
        id: 'show',
        title: 'Show',
        year: 2020,
        posterUrl: null,
        rating: null,
        bestQuality: null,
        variants: [variant('en-e', 'ENG'), variant('ge-e', 'GER')],
      },
    });
    backend.on('GET', '/api/catalog/series/en-e', {
      body: series('en-e', [{ number: 1, episodes: [episode('en-1', 1, 1), episode('ge-2', 1, 2), episode('en-3', 1, 3)] }]),
    });
    for (const id of ['en-1', 'ge-2', 'en-3']) {
      backend.on('PUT', `/api/profiles/p1/progress/episode/${id}`, ({ body }) => ({
        body: { kind: 'episode', itemId: id, updatedAt: '2026-09-27T00:00:00Z', ...(body as object) },
      }));
      backend.on('DELETE', `/api/profiles/p1/progress/episode/${id}`, { status: 204 });
    }
    await act(async () => void (await stores.progress.getState().load('p1', { force: true })));
    await render(<DetailsScreen section="series" masterId="show" />);
    await flush();
    const puts = () => backend.calls.filter((c) => c.method === 'PUT').map((c) => c.url.pathname.split('/').pop());

    // The row keeps Play, "…" and the version choice (D-078); the rest is in the episode's menu.
    expect(screen.queryByTestId('download-button')).toBeNull();
    expect(screen.queryByTestId('episode-en-1-mark')).toBeNull();
    await fireEvent.press(screen.getByTestId('episode-en-1-more'));
    const menu = within(screen.getByTestId('card-menu'));
    expect(menu.getByText('Download')).toBeTruthy();
    expect(menu.getByText('Open in another player')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('card-menu-watched'));
    await flush();
    expect(puts()).toEqual(['en-1']);
    expect(backend.calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ masterId: 'show', seriesId: 'en-e', episodeNumber: 1 });
    expect(screen.getByTestId('episode-en-1-watched')).toBeTruthy();
    expect(screen.queryByTestId('details-watched')).toBeNull();

    // Holding OK on an episode's Play button opens its menu.
    await fireEvent(screen.getByTestId('episode-ge-2'), 'longPress');
    expect(within(screen.getByTestId('card-menu')).getByText('Mark as watched')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('card-menu-watched'));
    await fireEvent.press(screen.getByTestId('episode-en-3-more'));
    await fireEvent.press(screen.getByTestId('card-menu-watched'));
    await flush();
    expect(puts()).toEqual(['en-1', 'ge-2', 'en-3']);
    // Every episode watched: the tag next to the title, and the note behind the series cover's tag.
    expect(screen.getByTestId('details-watched')).toBeTruthy();
    expect(stores.profilePrefs.getState().prefs.p1?.watchedSeries).toEqual(['show']);

    await fireEvent.press(screen.getByTestId('episode-en-1-more'));
    await fireEvent.press(screen.getByTestId('card-menu-unwatched'));
    await flush();
    expect(backend.calls.filter((c) => c.method === 'DELETE').map((c) => c.url.pathname.split('/').pop())).toEqual(['en-1']);
    expect(screen.queryByTestId('episode-en-1-watched')).toBeNull();
    expect(screen.queryByTestId('details-watched')).toBeNull();
    expect(stores.profilePrefs.getState().prefs.p1?.watchedSeries).toEqual([]);
  });

  it('marks one season watched or not watched; the other seasons stay as they were (issue #132)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/library/series/show', {
      body: { id: 'show', title: 'Show', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant('en-s', 'ENG')] },
    });
    backend.on('GET', '/api/catalog/series/en-s', {
      body: series('en-s', [
        { number: 1, episodes: [episode('a1', 1, 1), episode('a2', 1, 2)] },
        { number: 2, episodes: [episode('b1', 2, 1)] },
      ]),
    });
    for (const id of ['a1', 'a2', 'b1']) {
      backend.on('PUT', `/api/profiles/p1/progress/episode/${id}`, ({ body }) => ({
        body: { kind: 'episode', itemId: id, updatedAt: '2026-10-03T00:00:00Z', ...(body as object) },
      }));
      backend.on('DELETE', `/api/profiles/p1/progress/episode/${id}`, { status: 204 });
    }
    await act(async () => void (await stores.progress.getState().load('p1', { force: true })));
    await render(<DetailsScreen section="series" masterId="show" />);
    await flush();
    const toggle = () => screen.getByTestId('season-watched-toggle');

    // On the left of the season choice, in the same group as it (issue #159).
    let group = toggle().parent;
    while (group && within(group).queryByTestId('season-select') === null) group = group.parent;
    const order = within(group!)
      .getAllByTestId(/^season-/)
      .map((node) => node.props.testID)
      .filter((id, index, ids) => ids.indexOf(id) === index);
    expect(order.slice(0, 2)).toEqual(['season-watched-toggle', 'season-select']);

    expect(toggle()).toHaveProp('accessibilityLabel', 'Mark season as watched');
    await fireEvent.press(toggle());
    await flush();
    expect(backend.calls.filter((c) => c.method === 'PUT').map((c) => c.url.pathname.split('/').pop())).toEqual(['a1', 'a2']);
    expect(toggle()).toHaveProp('accessibilityLabel', 'Mark season as not watched');
    // Season 2 still to watch: the series is not watched.
    expect(screen.queryByTestId('details-watched')).toBeNull();

    await fireEvent.press(toggle());
    await flush();
    expect(backend.calls.filter((c) => c.method === 'DELETE').map((c) => c.url.pathname.split('/').pop())).toEqual(['a1', 'a2']);
    expect(toggle()).toHaveProp('accessibilityLabel', 'Mark season as watched');
  });
});

describe('episode description (issue #160)', () => {
  it('shows two lines; a touch shows all of it, another touch folds it again', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/library/series/long', {
      body: { id: 'long', title: 'Long', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant('lp', 'ENG')] },
    });
    backend.on('GET', '/api/catalog/series/lp', {
      body: series('lp', [{ number: 1, episodes: [{ ...episode('a1', 1, 1), plot: 'A long plot that goes on and on.' }] }]),
    });
    await render(<DetailsScreen section="series" masterId="long" />);
    await flush();
    const plot = () => screen.getByText(/A long plot that goes on and on\./);

    expect(await screen.findByText(/A long plot that goes on and on\./)).toHaveProp('numberOfLines', 2);
    // Not a D-pad stop: Play stays the first thing focused in an episode (D-078).
    expect(screen.getByTestId('plot-a1')).toHaveProp('focusable', false);
    await fireEvent.press(screen.getByTestId('plot-a1'));
    expect(plot().props.numberOfLines).toBeUndefined();
    await fireEvent.press(screen.getByTestId('plot-a1'));
    expect(plot()).toHaveProp('numberOfLines', 2);
  });
});

describe('TV episode list: moving the focus stays quick', () => {
  it('a focus move only draws the episode it leaves and the one it reaches again, not the whole season', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const backend = setupApp();
    backend.on('GET', '/api/library/series/many', {
      body: { id: 'many', title: 'Many', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant('mn', 'ENG')] },
    });
    backend.on('GET', '/api/catalog/series/mn', {
      body: series('mn', [{ number: 1, episodes: [1, 2, 3, 4, 5, 6].map((n) => episode(`g${n}`, 1, n)) }]),
    });
    await render(<DetailsScreen section="series" masterId="many" />);
    await flush();
    await screen.findByTestId('episode-g6');

    jest.useFakeTimers();
    await act(async () => void fireEvent(screen.getByTestId('episode-g1'), 'focus'));
    mockIconButtonRenders.clear();
    await act(async () => {
      fireEvent(screen.getByTestId('episode-g1'), 'blur');
      fireEvent(screen.getByTestId('episode-g2'), 'focus');
      jest.advanceTimersByTime(200);
    });
    expect(mockIconButtonRenders.get('episode-g1')).toBeGreaterThan(0);
    expect(mockIconButtonRenders.get('episode-g2')).toBeGreaterThan(0);
    for (const other of ['g3', 'g4', 'g5', 'g6']) expect(mockIconButtonRenders.get(`episode-${other}`)).toBeUndefined();
    // Up/Down still go straight to the episode above and below.
    expect(screen.getByTestId('episode-g4').props.nextFocusUp).toBe('episode-g3');
    expect(screen.getByTestId('episode-g4-more').props.nextFocusDown).toBe('episode-g5-more');
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
});

describe('episode description rolls on TV (issue #160)', () => {
  it('after a moment on an episode its description rolls; moving between its buttons keeps it, leaving stops it', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const backend = setupApp();
    backend.on('GET', '/api/library/series/roll', {
      body: { id: 'roll', title: 'Roll', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant('rl', 'ENG')] },
    });
    backend.on('GET', '/api/catalog/series/rl', {
      body: series('rl', [
        {
          number: 1,
          episodes: [
            { ...episode('r1', 1, 1), plot: 'First plot.' },
            { ...episode('r2', 1, 2), plot: 'Second plot.' },
          ],
        },
      ]),
    });
    await render(<DetailsScreen section="series" masterId="roll" />);
    await flush();
    await screen.findByTestId('plot-r1');

    jest.useFakeTimers();
    await act(async () => void fireEvent(screen.getByTestId('episode-r1'), 'focus'));
    await act(async () => void jest.advanceTimersByTime(1000));
    // Not yet: it waits a moment on the episode first.
    expect(screen.queryByTestId('plot-r1-rolling')).toBeNull();
    await act(async () => void jest.advanceTimersByTime(600));
    expect(screen.getByTestId('plot-r1-rolling')).toHaveTextContent('40m · First plot.');
    expect(screen.queryByTestId('plot-r2-rolling')).toBeNull();

    // Play → "…" in the same episode: it keeps rolling.
    await act(async () => {
      fireEvent(screen.getByTestId('episode-r1'), 'blur');
      fireEvent(screen.getByTestId('episode-r1-more'), 'focus');
      jest.advanceTimersByTime(500);
    });
    expect(screen.getByTestId('plot-r1-rolling')).toBeTruthy();

    // On to the next episode: the first one is two lines again; the next one rolls after its own wait.
    await act(async () => {
      fireEvent(screen.getByTestId('episode-r1-more'), 'blur');
      fireEvent(screen.getByTestId('episode-r2'), 'focus');
      jest.advanceTimersByTime(200);
    });
    expect(screen.queryByTestId('plot-r1-rolling')).toBeNull();
    expect(screen.getByTestId('plot-r1')).toBeTruthy();
    expect(screen.queryByTestId('plot-r2-rolling')).toBeNull();
    await act(async () => void jest.advanceTimersByTime(1500));
    expect(screen.getByTestId('plot-r2-rolling')).toBeTruthy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('a long description is not squeezed into the two lines: it keeps its height and rolls through it', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const backend = setupApp();
    backend.on('GET', '/api/library/series/long', {
      body: { id: 'long', title: 'Long', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant('lg', 'ENG')] },
    });
    backend.on('GET', '/api/catalog/series/lg', {
      body: series('lg', [{ number: 1, episodes: [{ ...episode('l1', 1, 1), plot: 'A long plot. '.repeat(20) }] }]),
    });
    await render(<DetailsScreen section="series" masterId="long" />);
    await flush();
    await screen.findByTestId('plot-l1');

    const timing = jest.spyOn(Animated, 'timing');
    jest.useFakeTimers();
    await act(async () => void fireEvent(screen.getByTestId('episode-l1'), 'focus'));
    await act(async () => void jest.advanceTimersByTime(1600));
    const window = screen.getByTestId('plot-l1-rolling');
    const text = within(window).getByText(/A long plot/);
    // The text lies outside the window's layout, so Android measures all of it (five lines here), not two.
    expect(text).toHaveStyle({ position: 'absolute' });
    await act(async () => void fireEvent(text, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 95 } } }));
    expect(window).toHaveStyle({ height: 38, overflow: 'hidden' });
    // It rolls through the three lines past the window, a line every 3 s.
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: -57, duration: 9000 }));
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
});

describe('movie details: the best version (D-087)', () => {
  it('equally good versions: the one in the app language is the best and starts, not the first', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/library/movies/m', {
      body: {
        id: 'm',
        title: 'Movie',
        year: 2020,
        posterUrl: null,
        rating: null,
        bestQuality: '1080p',
        variants: [
          { ...variant('alb', '1080p · ALB'), quality: '1080p', audioLanguages: ['ALB'] },
          { ...variant('en', '1080p · ENG'), quality: '1080p', audioLanguages: ['ENG'] },
        ],
      },
    });

    await render(<DetailsScreen section="movies" masterId="m" />);
    await flush();
    expect(screen.getByText('1080p · ENG (best)')).toBeTruthy();
    expect(screen.queryByText('1080p · ALB (best)')).toBeNull();
  });
});

describe('movie details: the version a title starts with (D-087)', () => {
  it("starts with the best version in the profile's language, even when another language has a better one", async () => {
    const backend = setupApp();
    await act(async () => void (await stores.profilePrefs.getState().update('p1', { languages: ['ENG'] })));
    backend.on('GET', '/api/library/movies/m', {
      body: {
        id: 'm',
        title: 'Movie',
        year: 2020,
        posterUrl: null,
        rating: null,
        bestQuality: '4K',
        variants: [
          { ...variant('alb', '4K · ALB'), quality: '4K', audioLanguages: ['ALB'] },
          { ...variant('en-720', '720p · ENG'), quality: '720p', audioLanguages: ['ENG'] },
          { ...variant('en', '1080p · ENG'), quality: '1080p', audioLanguages: ['ENG'] },
        ],
      },
    });

    await render(<DetailsScreen section="movies" masterId="m" />);
    await flush();
    expect(screen.getByTestId('variant-button').props.accessibilityLabel).toBe('Version / Stream Quality: 1080p · ENG');
  });
});

describe('landscape: two columns (issue #186, D-158)', () => {
  const portrait = Dimensions.get('window');
  /** The column (left or right) an element is in. */
  const column = (testID: string) => columnOf(screen.getByTestId(testID));
  const columnOf = (element: unknown) => {
    let node = element as { parent: unknown; props: { testID?: string } } | null;
    while (node && node.props.testID !== 'details-left' && node.props.testID !== 'details-right') node = node.parent as typeof node;
    return node?.props.testID ?? null;
  };
  beforeEach(() => {
    const window = { width: 960, height: 540, scale: 1, fontScale: 1 };
    Dimensions.set({ window, screen: window });
  });
  afterEach(() => Dimensions.set({ window: portrait, screen: portrait }));

  it('a movie: one column, the facts under the rest, all on one screen (D-158)', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/library/movies/m', {
      body: {
        id: 'm',
        title: 'Movie',
        year: 2020,
        posterUrl: null,
        rating: 7.5,
        bestQuality: null,
        variants: [variant('en', 'EN - Movie 1080p')],
      },
    });
    await render(<DetailsScreen section="movies" masterId="m" />);
    await flush();
    expect(screen.getByTestId('details-split')).toBeTruthy();
    expect(column('details-play')).toBe('details-left');
    expect(screen.getByText('Movie')).toBeTruthy();
    expect(screen.getByText('75% rating')).toBeTruthy();
    // One column: the facts (here the source name) are under the rest; the backdrop has the right side (D-158).
    const source = screen.getAllByText('EN - Movie 1080p');
    expect(columnOf(source[source.length - 1])).toBe('details-left');
    expect(screen.queryByTestId('details-right')).toBeNull();
    // The one column takes 2/3 of the screen (D-158).
    expect(StyleSheet.flatten(screen.getByTestId('details-left').props.style)).toMatchObject({ width: 640 });
  });

  it('a series: the episodes scroll on the right; on TV Right leaves the buttons and Left leaves an episode', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const backend = setupApp();
    backend.on('GET', '/api/library/series/wide', {
      body: { id: 'wide', title: 'Wide', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant('w', 'ENG')] },
    });
    backend.on('GET', '/api/catalog/series/w', {
      body: series('w', [{ number: 1, episodes: [episode('w-1', 1, 1), episode('w-2', 1, 2)] }]),
    });
    await render(<DetailsScreen section="series" masterId="wide" />);
    await flush();
    await flush();
    expect(column('details-play')).toBe('details-left');
    expect(column('episodes')).toBe('details-right');
    expect(column('episode-w-2')).toBe('details-right');
    // The left column keeps 42 %; the episodes use the phone's rows: no number column, buttons under the text (D-158).
    expect(StyleSheet.flatten(screen.getByTestId('details-left').props.style)).toMatchObject({ width: 403 });
    expect(within(screen.getByTestId('episode-list')).queryByText('2')).toBeNull();
    // Only the episodes scroll: the season choice stays above them (D-158).
    const list = screen.getByTestId('episode-list');
    expect(within(list).queryByTestId('episode-w-1')).toBeTruthy();
    expect(within(list).queryByText('Episodes')).toBeNull();
    // The buttons' row lets Right out to the episodes; each episode's row lets Left out to the buttons.
    type Host = { props: Record<string, unknown>; children: (Host | string)[] };
    const all = (node: Host): Host[] => [node, ...node.children.flatMap((child) => (typeof child === 'string' ? [] : all(child)))];
    const guides = all(screen.root as unknown as Host).filter((node) => typeof node.props.trapFocusRight === 'boolean');
    const holding = (testID: string) => guides.filter((node) => all(node).some((child) => child.props.testID === testID)).at(-1)!;
    expect(holding('details-play').props).toMatchObject({ trapFocusLeft: true, trapFocusRight: false });
    expect(holding('episode-w-1').props).toMatchObject({ trapFocusLeft: false, trapFocusRight: true });
    jest.restoreAllMocks();
  });

  it('portrait keeps the panel', async () => {
    Dimensions.set({ window: portrait, screen: portrait });
    const backend = setupApp();
    backend.on('GET', '/api/library/movies/m', {
      body: { id: 'm', title: 'Movie', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant('en', 'ENG')] },
    });
    await render(<DetailsScreen section="movies" masterId="m" />);
    await flush();
    expect(screen.queryByTestId('details-split')).toBeNull();
    expect(screen.getByTestId('details-play')).toBeTruthy();
  });
});

describe('details buttons on one line, or a "…" menu (D-279)', () => {
  const before = Dimensions.get('window');
  const open = async (width: number, height: number) => {
    const window = { width, height, scale: 1, fontScale: 1 };
    Dimensions.set({ window, screen: window });
    const backend = setupApp();
    backend.on('GET', '/api/library/movies/m', {
      body: { id: 'm', title: 'Movie', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant('en', 'ENG')] },
    });
    await render(<DetailsScreen section="movies" masterId="m" />);
    await flush();
  };
  afterEach(() => Dimensions.set({ window: before, screen: before }));

  it('a wide screen shows the round buttons, which do not wrap', async () => {
    await open(1280, 720);
    const icons = screen.getByTestId('details-icon-actions');
    expect(within(icons).getByTestId('download-button')).toBeTruthy();
    expect(within(icons).getByTestId('details-mylist')).toBeTruthy();
    expect(StyleSheet.flatten(icons.props.style).flexWrap).toBeUndefined();
    expect(screen.queryByTestId('details-more')).toBeNull();
  });

  it('a phone held upright has "…" with the same options in a list', async () => {
    await open(400, 850);
    expect(screen.queryByTestId('details-icon-actions')).toBeNull();
    expect(screen.queryByTestId('download-button')).toBeNull();
    await fireEvent.press(screen.getByTestId('details-more'));
    expect(screen.getByTestId('details-menu-download')).toBeTruthy();
    expect(screen.getByTestId('details-menu-watched')).toBeTruthy();
    // No trailer: none in the list either.
    expect(screen.queryByTestId('details-menu-trailer')).toBeNull();
    await fireEvent.press(screen.getByTestId('details-menu-mylist'));
    await flush();
    expect(screen.queryByTestId('details-menu-mylist')).toBeNull();
  });
});

describe('split or merge titles by hand (issue #243)', () => {
  const movie = (id: string, title: string, variants: ReturnType<typeof variant>[]) => ({
    id,
    title,
    year: 2020,
    posterUrl: null,
    rating: null,
    bestQuality: null,
    variants,
    regrouping: { merged: false, splitOff: false },
  });

  it('splits off the chosen version and shows the rest of the title', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/library/movies/m1', { body: movie('m1', 'Big Movie', [variant('a', '4K'), variant('b', 'CAM')]) });
    backend.on('GET', '/api/catalog/movies/a', { status: 404, body: {} });
    backend.on('POST', '/api/library/movies/m1/regroup', { body: { masterId: 'm1' } });
    navStore.getState().push({ name: 'details', section: 'movies', masterId: 'm1' });
    const revision = navStore.getState().libraryRevision;

    await render(<DetailsScreen section="movies" masterId="m1" />);
    await flush();
    await fireEvent.press(screen.getByTestId('details-regroup'));
    await fireEvent.press(screen.getByTestId('card-menu-split'));
    await flush();
    expect(backend.calls.find((call) => call.method === 'POST')?.body).toEqual({ action: 'split', streamId: 'a' });
    expect(navStore.getState().libraryRevision).toBe(revision + 1);
    expect(navStore.getState().stack.at(-1)).toEqual({ name: 'details', section: 'movies', masterId: 'm1' });
  });

  it('merges another title found by its name into this one', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/library/movies/m1', { body: movie('m1', 'Big Movie', [variant('a', '4K')]) });
    backend.on('GET', '/api/catalog/movies/a', { status: 404, body: {} });
    backend.on('GET', '/api/library/movies', {
      body: {
        total: 2,
        sorts: ['title'],
        items: [
          { id: 'm1', title: 'Big Movie', year: 2020, posterUrl: null, rating: null, bestQuality: null, variantCount: 1 },
          { id: 'm2', title: 'Big Movie Typo', year: 2020, posterUrl: null, rating: null, bestQuality: null, variantCount: 2 },
        ],
      },
    });
    backend.on('POST', '/api/library/movies/m1/regroup', { body: { masterId: 'm9' } });
    navStore.getState().push({ name: 'details', section: 'movies', masterId: 'm1' });

    await render(<DetailsScreen section="movies" masterId="m1" />);
    await flush();
    await fireEvent.press(screen.getByTestId('details-regroup'));
    // One version: nothing to split off.
    expect(screen.queryByTestId('card-menu-split')).toBeNull();
    await fireEvent.press(screen.getByTestId('card-menu-merge'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    await flush();
    // This title itself is not offered.
    expect(screen.queryByTestId('merge-pick-m1')).toBeNull();
    await fireEvent.press(screen.getByTestId('merge-pick-m2'));
    await flush();
    expect(backend.calls.find((call) => call.method === 'POST')?.body).toEqual({ action: 'merge', fromId: 'm2' });
    expect(navStore.getState().stack.at(-1)).toEqual({ name: 'details', section: 'movies', masterId: 'm9' });
  });

  it('offers no split or merge without a library database', async () => {
    const backend = setupApp();
    backend.on('GET', '/api/library/movies/m1', { body: { ...movie('m1', 'Big Movie', [variant('a', '4K')]), regrouping: undefined } });
    backend.on('GET', '/api/catalog/movies/a', { status: 404, body: {} });
    await render(<DetailsScreen section="movies" masterId="m1" />);
    await flush();
    expect(screen.queryByTestId('details-regroup')).toBeNull();
  });
});

describe('a season of 1,150 episodes is drawn in parts (D-273)', () => {
  const show = (id: string) => {
    const backend = setupApp();
    backend.on('GET', `/api/library/series/${id}`, {
      body: { id, title: 'Long', year: 2020, posterUrl: null, rating: null, bestQuality: null, variants: [variant(id, 'ENG')] },
    });
    backend.on('GET', `/api/catalog/series/${id}`, {
      body: series(id, [{ number: 1, episodes: Array.from({ length: 1150 }, (_, i) => episode(`l${i + 1}`, 1, i + 1)) }]),
    });
  };
  const drawn = () => screen.queryAllByText(/^l\d+ title$/).length;

  it('TV mounts only the episodes near the focus, the same height each', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    show('tv-long');
    await render(<DetailsScreen section="series" masterId="tv-long" />);
    await flush();
    expect(drawn()).toBe(9);
    expect(screen.getByTestId('episodes-spacer-9')).toHaveStyle({ height: expect.any(Number) });
    await act(async () => void fireEvent(screen.getByTestId('episode-l8'), 'focus'));
    await flush();
    expect(screen.getByText('l16 title')).toBeTruthy();
    expect(drawn()).toBeLessThanOrEqual(17);
    jest.restoreAllMocks();
  });

  it('phones draw 50, then 50 more near the end of the scroll', async () => {
    show('phone-long');
    await render(<DetailsScreen section="series" masterId="phone-long" />);
    await flush();
    expect(drawn()).toBe(50);
    await fireEvent.scroll(screen.getByTestId('details-scroll'), {
      nativeEvent: { contentOffset: { y: 5000 }, contentSize: { height: 6000 }, layoutMeasurement: { height: 800 } },
    });
    expect(drawn()).toBe(100);
  });
});

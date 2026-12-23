import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { listSeriesVersion, type Episode } from '@iptv/shared';
import { QuickDrawer } from '../player/QuickDrawer';
import { setupApp } from '../../test/utils';

const episodes: Episode[] = Array.from({ length: 1150 }, (_, i) => ({
  id: `q${i + 1}`,
  seasonNumber: 1,
  episodeNumber: i + 1,
  title: `Folge ${i + 1}`,
  plot: null,
  stillUrl: null,
  durationSeconds: null,
  containerExtension: 'mkv',
}));
const series = listSeriesVersion({
  seriesId: 's',
  label: 'ENG',
  details: { seasons: [{ number: 1, name: 'Season 1', coverUrl: null, episodes }] } as never,
});

const drawer = () =>
  render(
    <QuickDrawer
      initialTab="episodes"
      audio={[]}
      subtitles={[]}
      subtitlesOff={jest.fn()}
      variants={[]}
      series={series}
      currentStreamId="q500"
      onVariant={jest.fn()}
      onEpisode={jest.fn()}
      onClose={jest.fn()}
    />,
  );

// The test renderer has no native focus guide to hand `destinations` to.
jest.mock('react-native/Libraries/Components/View/ViewNativeComponent', () => {
  const actual = jest.requireActual('react-native/Libraries/Components/View/ViewNativeComponent');
  return { __esModule: true, ...actual, default: actual.default, Commands: { setDestinations: jest.fn() } };
});

describe('player drawer in a long season (D-273)', () => {
  beforeEach(() => void setupApp());
  afterEach(() => jest.restoreAllMocks());

  it('TV mounts only the episodes around the one playing', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    await drawer();
    expect(screen.getByTestId('quick-drawer-current-episode')).toBeTruthy();
    expect(screen.getAllByText(/Folge \d+$/)).toHaveLength(17);
  });

  it('phones start at the one playing, with a button for the earlier ones', async () => {
    await drawer();
    expect(screen.getAllByText(/Folge \d+$/)).toHaveLength(50);
    expect(screen.queryByText(/Folge 400$/)).toBeNull();
    await act(async () => void fireEvent.press(screen.getByText('Earlier episodes')));
    expect(screen.getByText(/Folge 450$/)).toBeTruthy();
  });
});

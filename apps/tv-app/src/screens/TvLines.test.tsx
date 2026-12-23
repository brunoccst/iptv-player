import { appLog } from '@iptv/shared';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform, Pressable, Text } from 'react-native';
import { CenterPage } from '../components/CenterScroll';
import { useRowFocus } from '../components/FocusRow';
import { TvLines } from './titles';

function Card({ title }: { title: string }) {
  const rowFocus = useRowFocus();
  return (
    <Pressable accessibilityRole="button" onFocus={() => rowFocus?.()}>
      <Text>{title}</Text>
    </Pressable>
  );
}

const lines = Array.from({ length: 30 }, (_, i) => [{ id: `m${i}`, title: `Movie ${i}` }]) as never;
const layout = (y: number, height: number) => ({ nativeEvent: { layout: { x: 0, y, width: 900, height } } });

describe('TvLines (D-094)', () => {
  it('gives every line the first line’s height and centres the focused line from its place in the page, like Home', async () => {
    const centerAt = jest.fn();
    // The search results sit in a section 1000 px down the page.
    const parentY = { current: 1000 };
    await render(
      <CenterPage.Provider value={{ centerAt }}>
        <TvLines lines={lines} renderLine={(line) => <Card title={line[0]!.title} />} parentY={parentY} />
      </CenterPage.Provider>,
    );
    // The block starts 500 px into its section.
    await fireEvent(screen.getByTestId('grid-lines'), 'layout', layout(500, 12000));
    await fireEvent(screen.getByTestId('grid-line-0'), 'layout', layout(0, 400));
    expect(screen.getByTestId('grid-line-3')).toHaveStyle({ height: 400 });
    expect(screen.getByTestId('grid-spacer-9')).toHaveStyle({ height: 400 });

    // Each move scrolls once, on the same key press.
    await fireEvent(within(screen.getByTestId('grid-line-3')).getByRole('button'), 'focus');
    expect(centerAt).toHaveBeenCalledTimes(1);
    expect(centerAt).toHaveBeenLastCalledWith(1000 + 500 + 3 * 400, 400);
    await fireEvent(within(screen.getByTestId('grid-line-4')).getByRole('button'), 'focus');
    expect(centerAt).toHaveBeenCalledTimes(2);
    expect(centerAt).toHaveBeenLastCalledWith(1000 + 500 + 4 * 400, 400);
  });

  it('moves between lines without re-rendering them, and keeps Up inside below the first line (D-094)', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const renderLine = jest.fn((line: { title: string }[]) => <Card title={line[0]!.title} />);
    await render(
      <CenterPage.Provider value={{ centerAt: jest.fn() }}>
        <TvLines lines={lines} renderLine={renderLine} />
      </CenterPage.Provider>,
    );
    await fireEvent(screen.getByTestId('grid-line-0'), 'layout', layout(0, 400));
    expect(screen.getByTestId('grid-lines')).toHaveProp('trapFocusUp', false);

    const before = renderLine.mock.calls.length;
    for (const index of [1, 2, 3, 2, 1]) await fireEvent(within(screen.getByTestId(`grid-line-${index}`)).getByRole('button'), 'focus');
    // Within the mounted lines a move re-renders none of them.
    expect(renderLine.mock.calls.length).toBe(before);
    // Below the first line, Up cannot jump over unmounted lines to the category bar.
    expect(screen.getByTestId('grid-lines')).toHaveProp('trapFocusUp', true);

    await fireEvent(within(screen.getByTestId('grid-line-0')).getByRole('button'), 'focus');
    expect(screen.getByTestId('grid-lines')).toHaveProp('trapFocusUp', false);
    jest.restoreAllMocks();
  });

  it('keeps no far line mounted and keeps a held key inside, so it cannot skip over spacers (D-266)', async () => {
    jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    const warn = jest.spyOn(appLog, 'warn');
    const preferred: boolean[] = [];
    const renderLine = (line: { title: string }[], index: number, preferFocus?: boolean) => {
      if (index === 0) preferred.push(!!preferFocus);
      return <Card title={line[0]!.title} />;
    };
    await render(
      <CenterPage.Provider value={{ centerAt: jest.fn() }}>
        <TvLines lines={lines} renderLine={renderLine as never} />
      </CenterPage.Provider>,
    );
    await fireEvent(screen.getByTestId('grid-line-0'), 'layout', layout(0, 400));
    const focus = (index: number) => fireEvent(within(screen.getByTestId(`grid-line-${index}`)).getByRole('button'), 'focus');
    expect(preferred.at(-1)).toBe(true);
    expect(screen.getByTestId('grid-lines')).toHaveProp('trapFocusDown', true);

    for (const index of [0, 6, 12, 18]) await focus(index);
    // The first line is a spacer too: held Up finds nothing above the mounted lines and waits.
    expect(screen.getByTestId('grid-spacer-0')).toHaveStyle({ height: 400 });
    expect(screen.queryByTestId('grid-line-0')).toBeNull();

    // Mounted again on the way back, without asking for the focus.
    await focus(12);
    await focus(6);
    expect(screen.getByTestId('grid-line-0')).toBeTruthy();
    expect(preferred.at(-1)).toBe(false);

    // On the last line Down may leave the block.
    for (const index of [12, 18, 24, 29]) await focus(index);
    expect(screen.getByTestId('grid-lines')).toHaveProp('trapFocusDown', false);

    warn.mockClear();
    await focus(28);
    expect(warn).not.toHaveBeenCalled();
    await focus(24);
    expect(warn).toHaveBeenCalledWith('focus', 'grid: jumped from line 28 to line 24');
    jest.restoreAllMocks();
  });
});

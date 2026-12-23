import { createFocusTracker, padTitles, summaryLines } from './listTest';

describe('list test measurements (issue #230)', () => {
  it('counts skipped lines, column changes, dead presses and the focus leaving', () => {
    const tracker = createFocusTracker(5, () => 50);
    tracker.focus(1);
    tracker.focus(6); // one line down, same column
    tracker.focus(17); // two lines, another column
    expect(tracker.stats).toMatchObject({ skipped: 1, columnChanges: 1, deepest: 3 });

    tracker.press('down')();
    expect(tracker.stats.deadPresses).toBe(1);
    const moved = tracker.press('down');
    tracker.focus(22);
    moved();
    expect(tracker.stats.deadPresses).toBe(1);

    tracker.blur();
    expect(tracker.checkLeft()).toEqual({ line: 4, key: 'down' });
    expect(tracker.stats.left).toBe(1);
  });

  it('does not count a press at the ends, or leaving from the first line', () => {
    const tracker = createFocusTracker(5, () => 10);
    tracker.focus(0);
    tracker.press('up')();
    tracker.blur();
    tracker.checkLeft();
    tracker.focus(5);
    tracker.press('down')();
    expect(tracker.stats).toMatchObject({ deadPresses: 0, left: 0 });
  });

  it('repeats a small library under new ids and leaves a big one alone', () => {
    const padded = padTitles([{ id: 'a' }, { id: 'b' }], 5);
    expect(padded.map((item) => item.id)).toEqual(['a', 'b', 'a#2', 'b#3', 'a#4']);
    const big = [{ id: 'a' }, { id: 'b' }];
    expect(padTitles(big, 2)).toBe(big);
  });

  it('writes four short lines', () => {
    const lines = summaryLines({
      version: 'flat',
      titles: 240,
      columns: 5,
      viewport: 2,
      content: null,
      fixedHeight: 360,
      firstRowsMs: 120.4,
      frames: null,
      focus: createFocusTracker(5, () => 0).stats,
      memory: { before: { heapMb: 20, totalMb: 200 }, highest: null, after: null },
    });
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('flat: 240 titles in 5 columns, height 2 (fixed 360 retry), content ?, first rows 120 ms');
    expect(lines.join('\n').length).toBeLessThan(500);
  });
});

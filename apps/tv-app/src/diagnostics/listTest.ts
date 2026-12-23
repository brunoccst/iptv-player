/** Measurements of the TV's FlatList test screen (issue #230, test build only). No React here, so tests can drive it. */

/** A focus change this long after a press is no longer that press's. */
export const PRESS_WAIT_MS = 600;

export interface FocusStats {
  /** Up/Down presses seen. */
  presses: number;
  /** Lines focused one after another that were not neighbours. */
  skipped: number;
  /** Up/Down moves that also changed the column (outside a shorter last line). */
  columnChanges: number;
  /** Presses with no focus move, away from the list's ends. */
  deadPresses: number;
  /** Times the focus left the list below its first line. */
  left: number;
  /** Furthest line that had the focus. */
  deepest: number;
}

/** Follows the focus over a list of `columns` wide lines. `index` is the focused title's place in the list. */
export function createFocusTracker(columns: number, count: () => number) {
  const stats: FocusStats = { presses: 0, skipped: 0, columnChanges: 0, deadPresses: 0, left: 0, deepest: 0 };
  let line: number | null = null;
  let column = 0;
  let inside = false;
  let moves = 0;
  let lastKey: 'up' | 'down' | null = null;
  return {
    stats,
    /** Returns the lines jumped over, when the move was more than one line. */
    focus(index: number): { from: number; to: number; key: 'up' | 'down' | null } | null {
      let skip = null;
      const next = Math.floor(index / columns);
      const nextColumn = index % columns;
      if (line !== null && next !== line) {
        if (Math.abs(next - line) > 1) {
          stats.skipped++;
          skip = { from: line, to: next, key: lastKey };
        }
        if (nextColumn !== column) stats.columnChanges++;
      }
      line = next;
      column = nextColumn;
      inside = true;
      moves++;
      stats.deepest = Math.max(stats.deepest, next);
      return skip;
    },
    /** The focused item lost the focus; call `checkLeft` shortly after. */
    blur() {
      inside = false;
    },
    /** Counts the focus leaving below the first line, and says from where and after which key; else null. */
    checkLeft(): { line: number; key: 'up' | 'down' | null } | null {
      if (inside || line === null || line === 0) return null;
      stats.left++;
      const from = { line, key: lastKey };
      line = null;
      return from;
    },
    /** A press of Up or Down. Returns the check to run `PRESS_WAIT_MS` later. */
    press(key: 'up' | 'down') {
      stats.presses++;
      lastKey = key;
      const before = moves;
      return () => {
        if (moves !== before || !inside || line === null) return;
        const last = Math.ceil(count() / columns) - 1;
        if (key === 'up' ? line > 0 : line < last) stats.deadPresses++;
      };
    },
  };
}

/** A small library (the emulator's) is repeated up to `min` titles, each with its own id, so there is enough to scroll. */
export function padTitles<T extends { id: string }>(items: T[], min: number): T[] {
  if (items.length === 0 || items.length >= min) return items;
  return Array.from({ length: min }, (_, index) => {
    const item = items[index % items.length]!;
    return index < items.length ? item : { ...item, id: `${item.id}#${index}` };
  });
}

export interface ListTestResult {
  version: string;
  titles: number;
  columns: number;
  viewport: number | null;
  content: number | null;
  fixedHeight: number | null;
  firstRowsMs: number | null;
  frames: { total: number; slow: number; dropped: number; longestMs: number } | null;
  focus: FocusStats;
  memory: { before: Memory | null; highest: Memory | null; after: Memory | null };
}

export interface Memory {
  heapMb: number;
  totalMb: number;
}

export const highest = (a: Memory | null, b: Memory): Memory =>
  a ? { heapMb: Math.max(a.heapMb, b.heapMb), totalMb: Math.max(a.totalMb, b.totalMb) } : b;

/** The few lines a version leaves in the Log. */
export function summaryLines(result: ListTestResult): string[] {
  const { version, focus, frames, memory } = result;
  const number = (value: number | null) => (value === null ? '?' : String(Math.round(value)));
  const mb = (value: Memory | null) => (value ? `${value.totalMb}/${value.heapMb}` : '?');
  return [
    `${version}: ${result.titles} titles in ${result.columns} columns, height ${number(result.viewport)}` +
      `${result.fixedHeight ? ` (fixed ${result.fixedHeight} retry)` : ''}, content ${number(result.content)}, first rows ${number(result.firstRowsMs)} ms`,
    `${version}: frames ${frames ? `${frames.total}, slow ${frames.slow}, dropped ${frames.dropped}, longest ${frames.longestMs} ms` : 'not counted (no presses)'}`,
    `${version}: presses ${focus.presses}, deepest line ${focus.deepest}, skipped ${focus.skipped}, column changed ${focus.columnChanges}, dead ${focus.deadPresses}, left list ${focus.left}`,
    `${version}: memory MB total/heap before ${mb(memory.before)}, highest ${mb(memory.highest)}, after ${mb(memory.after)}`,
  ];
}

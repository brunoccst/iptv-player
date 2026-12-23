import {
  Fragment,
  memo,
  startTransition,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
// Read through the namespace: React Native Web (desktop) has no TVFocusGuideView, and a named import of it fails there.
import * as ReactNative from 'react-native';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewInstance,
} from 'react-native';
import {
  appLog,
  LIBRARY_SORT_OPTIONS,
  sortChoiceKey,
  type LibrarySection,
  type LibrarySort,
  type LibrarySortChoice,
  type MasterCard,
  t,
} from '@iptv/shared';
import { useHeldKeyView, useScreenHost } from './host';
import { GRID_GAP, useGridColumns } from './MyListScreen';
import { TitleCard } from './TitleCard';
import { ErrorText, errorText } from './ui/Feedback';
import { CenterFocus, CenteringScrollView, useCenterPage } from './ui/CenterScroll';
import { FocusRow, RowFocus } from './ui/FocusRow';
import { Select } from './ui/Select';
import { colors, useSizes } from './ui/theme';

const GRID_PAGE = 100;

/**
 * Web `PagedGrid`: titles for a section (category or search), 100 per page; the next page loads near the end with a spinner.
 * `header` renders above the grid (page title, chips); with `onSort` a "Sort by" select follows it.
 */
export function TitleGrid({
  section,
  categoryId = null,
  search = null,
  sort = null,
  onSort,
  header,
  testID,
  onScroll,
  emptyText,
}: {
  section: LibrarySection;
  categoryId?: string | null;
  search?: string | null;
  sort?: LibrarySortChoice | null;
  onSort?(choice: LibrarySortChoice): void;
  header?: ReactElement;
  testID?: string;
  onScroll?(event: NativeSyntheticEvent<NativeScrollEvent>): void;
  /** Text when there are no titles (default "No titles found."). */
  emptyText?: string;
}) {
  const host = useScreenHost();
  // Opened from the top nav, the focus stays there. Read once: a later change must not take the focus (D-271).
  const [takesFocus] = useState(() => !host.openedFromNav?.());
  const page = host.hooks.usePagedLibrary(section, { categoryId, search, sort }, GRID_PAGE);
  const { columns, itemWidth } = useGridColumns();
  const { gutter } = useSizes();
  // Rendered line by line: each line is a focus row, so Left/Right at its ends stop instead of moving up or down.
  const items = page.items;
  const lines = useMemo(() => {
    const result: (typeof items)[] = [];
    for (let start = 0; start < items.length; start += columns) result.push(items.slice(start, start + columns));
    return result;
  }, [items, columns]);

  const empty = page.loadingFirst ? (
    <ActivityIndicator size="large" color={colors.accent} style={styles.first} accessibilityLabel={t('Loading')} />
  ) : page.error ? (
    <View style={{ marginHorizontal: gutter }}>
      <ErrorText>{errorText(page.error)}</ErrorText>
    </View>
  ) : (
    <Text style={[styles.muted, { marginHorizontal: gutter }]}>{emptyText ?? t('No titles found.')}</Text>
  );

  const listHeader =
    onSort && sort ? (
      <>
        {header}
        <SortBar value={sort} sorts={page.sorts ?? [sort.sort]} onChange={onSort} />
      </>
    ) : (
      header
    );
  const renderLine = (line: MasterCard[], lineIndex: number, preferFocus = true) => (
    <FocusRow key={line[0]!.id} style={[styles.line, { paddingHorizontal: gutter }]}>
      {line.map((item, index) => (
        <TitleCard
          key={item.id}
          section={section}
          item={item}
          width={itemWidth}
          hasTVPreferredFocus={Platform.isTV && takesFocus && preferFocus && lineIndex === 0 && index === 0}
        />
      ))}
    </FocusRow>
  );
  const footer = page.loadingMore ? (
    <ActivityIndicator style={styles.more} size="large" color={colors.accent} accessibilityLabel={t('Loading more')} />
  ) : (
    <View style={styles.bottom} />
  );

  // TV: a plain ScrollView, like Home. A FlatList on Android TV got a 2 px viewport on the Movies/Series pages: nothing
  // under the header showed and every frame took seconds, which froze the app (D-093). Pages load as it scrolls; only
  // the lines near the focus are mounted, and the focused title is kept in the middle of the screen (D-094).
  if (Platform.isTV) {
    return (
      <TvGrid
        testID={testID ?? `grid-${section}`}
        header={listHeader}
        lines={lines}
        empty={empty}
        renderLine={renderLine}
        loadingMore={page.loadingMore}
        onScroll={onScroll}
        onNearEnd={page.loadMore}
      />
    );
  }

  // Desktop (React Native Web): the window scrolls, so every line is in the page and the next page loads when the
  // app's sensor at the end comes into view (DECISIONS.md#d-195).
  if (Platform.OS === 'web') {
    const { Page, EndSensor } = host;
    return (
      <Page testID={testID ?? `grid-${section}`}>
        {listHeader}
        {lines.length === 0 ? empty : lines.map((line, index) => renderLine(line, index))}
        {page.loadingMore ? footer : page.hasMore && lines.length > 0 && EndSensor ? <EndSensor onReached={page.loadMore} /> : null}
      </Page>
    );
  }

  return (
    <FlatList
      key={columns}
      testID={testID ?? `grid-${section}`}
      style={styles.list}
      data={lines}
      keyExtractor={(line) => line[0]!.id}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={empty}
      renderItem={({ item: line, index: lineIndex }) => renderLine(line, lineIndex)}
      onEndReached={page.loadMore}
      onEndReachedThreshold={1.5}
      onScroll={onScroll}
      scrollEventThrottle={100}
      ListFooterComponent={footer}
      removeClippedSubviews={false}
      initialNumToRender={3}
      maxToRenderPerBatch={2}
      windowSize={5}
    />
  );
}

/** `preferFocus`: false once the focus has been on these lines, so a line that mounts again never takes it. */
type RenderLine<L = MasterCard[]> = (line: L, index: number, preferFocus?: boolean) => ReactElement;

const cardLineKey = (line: unknown) => (line as MasterCard[])[0]!.id;

/** Lines kept mounted above and below the focused one on TV; the rest are empty spacers of the same height. */
const MOUNTED_AROUND = 8;
/** The mounted lines move only when the focus gets this close to their edge, a few lines at a time (D-094). */
const WINDOW_EDGE = 3;

/**
 * TV grid (D-093, D-094): a scroll view that asks for the next page when its end is within one and a half screens.
 * Only the lines near the focused one are mounted: with every loaded page mounted, a Chromecast slowed down for good
 * after the first extra page. A note at the bottom of the screen shows while a page loads, and the focused title is
 * kept in the middle of the screen.
 */
function TvGrid({
  testID,
  header,
  lines,
  empty,
  renderLine,
  loadingMore,
  onScroll,
  onNearEnd,
}: {
  testID: string;
  header: ReactNode;
  lines: MasterCard[][];
  empty: ReactNode;
  renderLine: RenderLine;
  loadingMore: boolean;
  onScroll?(event: NativeSyntheticEvent<NativeScrollEvent>): void;
  onNearEnd(): void;
}) {
  const viewport = useRef(0);
  const offset = useRef(0);
  const content = useRef(0);
  const check = () => {
    if (viewport.current > 0 && content.current > 0 && content.current - offset.current - viewport.current < viewport.current * 1.5)
      onNearEnd();
  };
  return (
    <View style={styles.list}>
      <CenteringScrollView
        testID={testID}
        style={styles.list}
        onlyCentering
        onLayout={(event) => {
          viewport.current = event.nativeEvent.layout.height;
          check();
        }}
        onContentSizeChange={(_width, height) => {
          content.current = height;
          check();
        }}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.y;
          check();
          onScroll?.(event);
        }}
      >
        {header}
        {lines.length === 0 ? empty : <TvLines lines={lines} renderLine={renderLine} onNearEnd={onNearEnd} />}
        <View style={styles.bottom} />
      </CenteringScrollView>
      {loadingMore ? <LoadingMoreNote /> : null}
    </View>
  );
}

/** "Loading more titles…" at the bottom of the screen, over the page (TV). */
export function LoadingMoreNote() {
  return (
    <View style={styles.loadingNote} pointerEvents="none" accessibilityRole="alert" testID="grid-loading-more">
      <ActivityIndicator size="small" color={colors.accent} />
      <Text style={styles.loadingText}>{t('Loading more titles…')}</Text>
    </View>
  );
}

/**
 * TV lines of cards (D-094): only the lines within MOUNTED_AROUND of the focus are
 * mounted, the others are empty spacers; when the focus reaches one of the last two lines, `onNearEnd` asks for the
 * next page. Used by the Movies/Series grid and the search results.
 *
 * Every line, mounted or spacer, has the height of the first one, so swapping lines for spacers never moves the page.
 * The focused line is centred exactly like the rows on Home: its place in the page comes from layout (where the block
 * sits, plus index × line height), and the page scrolls there on the same key press, with nothing measured.
 * `parentY` is where the block's parent sits in the page, when the block is not directly in the scroll view (search).
 *
 * Moving between lines must stay light (D-094): lines are memoised, so a move re-renders nothing; the mounted lines
 * move only when the focus nears their edge, as a low-priority update that never holds up the key press.
 *
 * A line is a row of cards, or anything else with its own `keyOf` (a long season's episodes, D-273). Such a list can
 * give the height every line has (`fixedHeight`), so not even the first draw mounts them all, and start away from the
 * top (`initialLine`): the lines there are mounted and in view, and `entry` is where the focus goes on entering.
 *
 * A held key is faster than lines are mounted. At the edge of the mounted lines the focus must wait: it is kept inside
 * the block while there are lines above or below it, and no line stays mounted far from the focus (not even the first),
 * so the focus search finds nothing to skip to. A first line kept mounted caught held Up from line 33 (D-266).
 */
export function TvLines<L = MasterCard[]>({
  lines,
  renderLine,
  onNearEnd,
  testPrefix = 'grid',
  parentY,
  keyOf = cardLineKey,
  fixedHeight,
  initialLine = 0,
  entry,
}: {
  lines: L[];
  renderLine: RenderLine<L>;
  onNearEnd?(): void;
  testPrefix?: string;
  parentY?: RefObject<number>;
  keyOf?: (line: L) => string;
  fixedHeight?: number;
  initialLine?: number;
  entry?: ViewInstance;
}) {
  const { TVFocusGuideView } = ReactNative;
  const HeldKey = useHeldKeyView() ?? Fragment;
  const [windowCenter, setWindowCenter] = useState(initialLine);
  const [lineHeight, setLineHeight] = useState(fixedHeight ?? 0);
  const [onFirstLine, setOnFirstLine] = useState(initialLine === 0);
  const [entered, setEntered] = useState(false);
  // How many lines there were when the focus reached the last one (0: not on it); a new page makes more below again.
  const [endedAt, setEndedAt] = useState(0);
  const page = useCenterPage();
  const blockY = useRef(0);
  // The focused line and what was on it, to note a jump in the Log.
  const last = useRef<{ index: number; first?: string }>(undefined);
  // The latest values for the focus handler, which stays the same function so the lines never re-render for it.
  const latest = useRef({ page, lineHeight, windowCenter, lines, onNearEnd, parentY, testPrefix, keyOf });
  latest.current = { page, lineHeight, windowCenter, lines, onNearEnd, parentY, testPrefix, keyOf };
  const startedAt = useRef(false);
  const focusLine = useCallback((index: number) => {
    const now = latest.current;
    // One key press moves one line. More means the focus search skipped lines (D-094): a TV log must show it.
    const before = last.current;
    const first = now.lines[0] === undefined ? undefined : now.keyOf(now.lines[0]);
    setEntered(true);
    if (before && before.first === first && Math.abs(index - before.index) > 1)
      appLog.warn('focus', `${now.testPrefix}: jumped from line ${before.index} to line ${index}`);
    last.current = { index, first };
    if (now.page && now.lineHeight)
      now.page.centerAt((now.parentY?.current ?? 0) + blockY.current + index * now.lineHeight, now.lineHeight);
    setOnFirstLine(index === 0);
    setEndedAt(index === now.lines.length - 1 ? now.lines.length : 0);
    if (Math.abs(index - now.windowCenter) > MOUNTED_AROUND - WINDOW_EDGE) startTransition(() => setWindowCenter(index));
    if (index >= now.lines.length - 2) now.onNearEnd?.();
  }, []);
  const measureFirst = useCallback((height: number) => setLineHeight((known) => known || height), []);
  return (
    <TVFocusGuideView
      testID={`${testPrefix}-lines`}
      trapFocusUp={Platform.isTV && !onFirstLine}
      trapFocusDown={Platform.isTV && endedAt !== lines.length}
      // Emptied once the focus has been in: the guide keeps its last destinations otherwise.
      destinations={entry ? (entered ? [] : [entry]) : undefined}
      onLayout={(event) => {
        blockY.current = event.nativeEvent.layout.y;
        // Starting away from the top: bring that line into view, once.
        if (initialLine > 0 && !startedAt.current && page && lineHeight) {
          startedAt.current = true;
          page.centerAt((parentY?.current ?? 0) + blockY.current + initialLine * lineHeight, lineHeight);
        }
      }}
    >
      {/* Held ↑ / ↓ moves slowly enough to follow (D-267). Inside the guide, so the block's place in the page stays. */}
      <HeldKey>
        {/* The line centres itself: cards must not measure and scroll too. */}
        <CenterFocus.Provider value={null}>
          {lines.map((line, index) => (
            <TvLine
              key={keyOf(line)}
              lineKey={keyOf(line)}
              line={line}
              index={index}
              focused={last}
              lineHeight={lineHeight}
              testPrefix={testPrefix}
              // A spacer gets none, so a new `renderLine` draws only the mounted lines again.
              renderLine={
                Math.abs(index - Math.min(windowCenter, lines.length - 1)) <= MOUNTED_AROUND || !lineHeight
                  ? (renderLine as RenderLine<unknown>)
                  : undefined
              }
              onFocusLine={focusLine}
              onFirstHeight={index === 0 && !fixedHeight ? measureFirst : undefined}
            />
          ))}
        </CenterFocus.Provider>
      </HeldKey>
    </TVFocusGuideView>
  );
}

/** One line of `TvLines`, or its spacer; re-renders only when its own props change. */
const TvLine = memo(function TvLine({
  line,
  lineKey,
  index,
  lineHeight,
  testPrefix,
  renderLine,
  onFocusLine,
  onFirstHeight,
  focused,
}: {
  line: unknown;
  lineKey: string;
  index: number;
  focused: RefObject<{ first?: string } | undefined>;
  lineHeight: number;
  testPrefix: string;
  /** Missing: not mounted. */
  renderLine: RenderLine<unknown> | undefined;
  onFocusLine(index: number): void;
  onFirstHeight?(height: number): void;
}) {
  const focus = useCallback(() => onFocusLine(index), [onFocusLine, index]);
  if (!renderLine) return <View testID={`${testPrefix}-spacer-${index}`} style={{ height: lineHeight }} />;
  return (
    <View
      testID={`${testPrefix}-line-${index}`}
      style={lineHeight ? { height: lineHeight } : undefined}
      onLayout={onFirstHeight && !lineHeight ? (event) => onFirstHeight(event.nativeEvent.layout.height) : undefined}
    >
      <RowFocus.Provider value={focus}>
        {/* The first line's first card asks for the focus only until the focus has been here. */}
        {renderLine(line, index, index !== 0 || focused.current?.first !== lineKey)}
      </RowFocus.Provider>
    </View>
  );
});

/** Web "Sort by" menu: only the orders the library has data for. */
function SortBar({
  value,
  sorts,
  onChange,
}: {
  value: LibrarySortChoice;
  sorts: LibrarySort[];
  onChange(choice: LibrarySortChoice): void;
}) {
  const { gutter } = useSizes();
  const options = LIBRARY_SORT_OPTIONS.filter((option) => sorts.includes(option.sort));
  return (
    <FocusRow style={[styles.sortBar, { paddingHorizontal: gutter }]}>
      <Text style={[styles.muted, styles.noShrink]}>{t('Sort by')}</Text>
      <Select
        compact
        label={t('Sort by')}
        testID="sort"
        value={sorts.includes(value.sort) ? sortChoiceKey(value) : 'title-asc'}
        options={options.map((option) => ({ value: sortChoiceKey(option), label: option.label }))}
        onChange={(key) => {
          const choice = options.find((option) => sortChoiceKey(option) === key);
          if (choice) onChange({ sort: choice.sort, order: choice.order });
        }}
      />
    </FocusRow>
  );
}

const styles = StyleSheet.create({
  sortBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: -8, marginBottom: 16 },
  list: { flex: 1, backgroundColor: colors.bg },
  line: { flexDirection: 'row', gap: GRID_GAP, marginBottom: 24 },
  muted: { color: colors.muted, fontSize: 16 },
  noShrink: { flexShrink: 0 },
  first: { marginVertical: 40 },
  more: { marginVertical: 24 },
  bottom: { height: 60 },
  loadingNote: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: 'rgba(20,20,20,0.95)',
    borderWidth: 1,
    borderColor: colors.border,
    elevation: 12,
  },
  loadingText: { color: colors.text, fontSize: 16 },
});

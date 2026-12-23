/**
 * TV only, test build only (issue #230, never merged): the movies as poster lines in today's grid and in FlatLists, with
 * what each does under the D-pad written to the Log. No screen of the app changes. Texts are not translated.
 */
import { Dialog, ScreenHostProvider, TitleCard, TitleGrid, useGridColumns, useScreenHost, type ScreenHost } from '@iptv/screens';
import { GRID_GAP } from '@iptv/screens/src/MyListScreen';
import { SortBar } from '@iptv/screens/src/TitleGrid';
import { ChipBar } from '@iptv/screens/src/ui/ChipBar';
import { appLog, DEFAULT_LIBRARY_SORT, errorMessage, type LibrarySortChoice, type MasterCard } from '@iptv/shared';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as ReactNative from 'react-native';
import { ActivityIndicator, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { TvMedia } from '../../modules/tv-media';
import { CenterFocus, centeredOffset } from '../components/CenterScroll';
import { FocusButton } from '../components/FocusButton';
import { FocusRow, RowFocus } from '../components/FocusRow';
import { createFocusTracker, highest, padTitles, PRESS_WAIT_MS, summaryLines, type Memory } from '../diagnostics/listTest';
import '../screenHost';
import { useRemote } from '../tv/remote';
import { colors, useNavHeight, useSizes } from '../theme';

const VERSIONS = [
  { id: 'centred', label: '1 FlatList centred' },
  { id: 'flat', label: '2 FlatList' },
  { id: 'box', label: '3 FlatList in a box' },
  { id: 'grid', label: '4 Grid (today)' },
] as const;
type Version = (typeof VERSIONS)[number]['id'];

/** Titles a small library is repeated to, and rows of the box. */
const MIN_TITLES = 240;
const BOX_ROWS = 60;
/** Lines of the centred list kept drawn around the focused one, and how far the focus moves before they follow. */
const DRAWN_AROUND = 8;
const DRAWN_STEP = 3;
/** A list viewport lower than this shows nothing: the failure of D-094 (2 px) and issue #330. */
const MIN_VIEWPORT = 100;
const RETRY_AFTER_MS = 1500;
const MEMORY_EVERY_MS = 2000;
const LEFT_AFTER_MS = 300;

export function ListTestScreen() {
  const [version, setVersion] = useState<Version>('centred');
  // What outside the list had the focus last, for the line that says where it went.
  const elsewhere = useRef<string | null>(null);
  const navH = useNavHeight();
  const { gutter } = useSizes();
  return (
    <View style={[styles.screen, { paddingTop: navH + 8 }]} testID="list-test-screen">
      <FocusRow style={[styles.bar, { paddingHorizontal: gutter }]}>
        {VERSIONS.map((option, index) => (
          <FocusButton
            key={option.id}
            label={option.label}
            variant={option.id === version ? 'primary' : 'ghost'}
            hasTVPreferredFocus={index === 0}
            onFocus={() => (elsewhere.current = `the "${option.label}" button`)}
            onPress={() => setVersion(option.id)}
            testID={`list-test-${option.id}`}
          />
        ))}
      </FocusRow>
      {/* Nothing under the box, so only one list is measured at a time. */}
      {version === 'box' ? (
        <BoxVersion onClose={() => setVersion('grid')} />
      ) : (
        <Posters key={version} version={version} elsewhere={elsewhere} />
      )}
    </View>
  );
}

/** Height, frames, focus and memory of one version, written to the Log when it goes. */
function useMeasurements(version: Version, columns: number, count: () => number, elsewhere?: RefObject<string | null>) {
  const [measured] = useState(() => ({
    start: Date.now(),
    viewport: null as number | null,
    content: null as number | null,
    fixedHeight: null as number | null,
    firstRowsMs: null as number | null,
    titles: 0,
    counting: false,
    memory: { before: null as Memory | null, highest: null as Memory | null, after: null as Memory | null },
    tracker: createFocusTracker(columns, count),
    timers: new Set<ReturnType<typeof setTimeout>>(),
  }));

  const later = useCallback(
    (run: () => void, ms: number) => {
      const timer = setTimeout(() => {
        measured.timers.delete(timer);
        run();
      }, ms);
      measured.timers.add(timer);
    },
    [measured],
  );

  useRemote((event) => {
    if (event.action !== 'down' || (event.key !== 'up' && event.key !== 'down')) return;
    // Frames count from the first press, so building the page is not in them.
    if (!measured.counting) {
      measured.counting = true;
      void TvMedia.startFrameStats();
    }
    later(measured.tracker.press(event.key), PRESS_WAIT_MS);
  });

  useEffect(() => {
    const sample = async (): Promise<Memory> => ({
      heapMb: TvMedia.memoryInfo().javaHeapUsedMb,
      totalMb: await TvMedia.processMemoryMb(),
    });
    const take = async () => {
      const now = await sample();
      measured.memory.before ??= now;
      measured.memory.highest = highest(measured.memory.highest, now);
      return now;
    };
    // A measurement that fails says so and leaves a "?" in the summary; it must not lose the whole summary.
    const attempt = async <T,>(what: string, run: () => Promise<T>): Promise<T | null> => {
      try {
        return await run();
      } catch (error) {
        appLog.warn('list-test', `${version}: ${what} failed: ${errorMessage(error)}`);
        return null;
      }
    };
    appLog.info('list-test', `${version}: shown`);
    void attempt('memory', take);
    const interval = setInterval(() => void attempt('memory', take), MEMORY_EVERY_MS);
    return () => {
      clearInterval(interval);
      measured.timers.forEach(clearTimeout);
      void (async () => {
        const frames = measured.counting ? await attempt('frames', () => TvMedia.stopFrameStats()) : null;
        measured.memory.after = await attempt('memory', take);
        const lines = summaryLines({
          ...measured,
          version,
          columns,
          frames,
          focus: measured.tracker.stats,
        });
        lines.forEach((line) => appLog.info('list-test', line));
      })();
    };
  }, [measured, version, columns]);

  return useMemo(
    () => ({
      measured,
      rows() {
        measured.firstRowsMs ??= Date.now() - measured.start;
      },
      focus(index: number) {
        if (elsewhere) elsewhere.current = null;
        const skip = measured.tracker.focus(index);
        if (skip) appLog.warn('list-test', `${version}: jumped from line ${skip.from} to ${skip.to} after ${skip.key ?? 'no key'}`);
      },
      blur() {
        measured.tracker.blur();
        later(() => {
          const left = measured.tracker.checkLeft();
          if (!left) return;
          appLog.warn(
            'list-test',
            `${version}: left list after ${left.key ?? 'no key'} from line ${left.line}, focus now on ${elsewhere?.current ?? 'something else (top bar?)'}`,
          );
        }, LEFT_AFTER_MS);
      },
    }),
    [measured, later, version, elsewhere],
  );
}

/** A FlatList with no height gets one in px once, so its scrolling is still tested. */
function useHeightRetry(version: Version, measured: { viewport: number | null; fixedHeight: number | null }, ready: boolean) {
  const [height, setHeight] = useState<number | null>(null);
  const window = useWindowDimensions();
  useEffect(() => {
    if (!ready || height !== null) return;
    const timer = setTimeout(() => {
      if ((measured.viewport ?? 0) >= MIN_VIEWPORT) return;
      const fixed = Math.round(window.height * 0.6);
      appLog.warn('list-test', `${version}: height ${measured.viewport ?? '?'}, retrying with ${fixed} px`);
      measured.fixedHeight = fixed;
      setHeight(fixed);
    }, RETRY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [version, measured, ready, height, window.height]);
  return height;
}

/** The poster versions: the same titles and the same cards, only the list differs. */
function Posters({ version, elsewhere }: { version: 'grid' | 'flat' | 'centred'; elsewhere: RefObject<string | null> }) {
  const base = useScreenHost();
  const { columns, itemWidth } = useGridColumns();
  const titles = useRef<MasterCard[]>([]);
  const count = useCallback(() => titles.current.length, []);
  const measure = useMeasurements(version, columns, count, elsewhere);

  // The app's host, with the library repeated when small and the cards' focus followed.
  const host = useMemo<ScreenHost>(() => {
    const usePagedLibrary: ScreenHost['hooks']['usePagedLibrary'] = (...args) => {
      const page = base.hooks.usePagedLibrary(...args);
      // A chosen category keeps its own titles; only the whole library is repeated.
      const pad = page.done && !args[1].categoryId;
      const items = useMemo(() => (pad ? padTitles(page.items, MIN_TITLES) : page.items), [pad, page.items]);
      titles.current = items;
      measure.measured.titles = items.length;
      return { ...page, items };
    };
    const useTitleCard: ScreenHost['hooks']['useTitleCard'] = (...args) => {
      useEffect(() => measure.rows(), []);
      return base.hooks.useTitleCard(...args);
    };
    return {
      ...base,
      hooks: { ...base.hooks, usePagedLibrary, useTitleCard },
      focusTitle: (section, card) => {
        measure.focus(titles.current.findIndex((item) => item.id === card.id));
        base.focusTitle?.(section, card);
      },
      blurTitle: (id) => {
        measure.blur();
        base.blurTitle?.(id);
      },
    };
  }, [base, measure]);

  return (
    <ScreenHostProvider value={host}>
      {version === 'grid' ? (
        <View style={styles.screen} onLayout={(event) => (measure.measured.viewport = event.nativeEvent.layout.height)}>
          <TitleGrid
            section="movies"
            header={<Header />}
            testID="list-test-grid-list"
            onScroll={(event) => (measure.measured.content = event.nativeEvent.contentSize.height)}
          />
        </View>
      ) : version === 'flat' ? (
        <Flat columns={columns} itemWidth={itemWidth} measured={measure.measured} />
      ) : (
        <Centred columns={columns} itemWidth={itemWidth} measured={measure.measured} elsewhere={elsewhere} />
      )}
    </ScreenHostProvider>
  );
}

function Header() {
  const { gutter } = useSizes();
  return <Text style={[styles.header, { marginHorizontal: gutter }]}>Movies</Text>;
}

interface ListProps {
  columns: number;
  itemWidth: number;
  measured: { viewport: number | null; content: number | null; fixedHeight: number | null };
}

function useLines(items: MasterCard[], columns: number) {
  return useMemo(() => {
    const result: MasterCard[][] = [];
    for (let start = 0; start < items.length; start += columns) result.push(items.slice(start, start + columns));
    return result;
  }, [items, columns]);
}

function Line({ line, index, itemWidth }: { line: MasterCard[]; index: number; itemWidth: number }) {
  const { gutter } = useSizes();
  return (
    <FocusRow style={[styles.line, { paddingHorizontal: gutter }]}>
      {line.map((item, column) => (
        <TitleCard key={item.id} section="movies" item={item} width={itemWidth} hasTVPreferredFocus={index === 0 && column === 0} />
      ))}
    </FocusRow>
  );
}

/** What both FlatLists share with `TitleGrid`'s phone list. */
const LIST_PROPS = {
  onEndReachedThreshold: 1.5,
  scrollEventThrottle: 100,
  removeClippedSubviews: false,
  initialNumToRender: 3,
  maxToRenderPerBatch: 2,
  windowSize: 5,
};

/** Version 2: `TitleGrid`'s phone FlatList as it is, for comparison. */
function Flat({ columns, itemWidth, measured }: ListProps) {
  const page = useScreenHost().hooks.usePagedLibrary('movies', {}, 100);
  const lines = useLines(page.items, columns);
  const height = useHeightRetry('flat', measured, lines.length > 0);
  return (
    <FlatList
      key={height ?? 'flex'}
      testID="list-test-flat-list"
      style={height === null ? styles.screen : [styles.fixed, { height }]}
      data={lines}
      keyExtractor={(line) => line[0]!.id}
      ListHeaderComponent={<Header />}
      renderItem={({ item, index }) => <Line line={item} index={index} itemWidth={itemWidth} />}
      onLayout={(event) => (measured.viewport = event.nativeEvent.layout.height)}
      onContentSizeChange={(_width, size) => (measured.content = size)}
      onEndReached={page.loadMore}
      {...LIST_PROPS}
    />
  );
}

/**
 * Version 1: the same FlatList with the focused line kept in the middle (D-094), the Movies page's category chips and
 * "Sort by" as its header, a spinner while the next page loads, and the focus held inside below the first line.
 */
function Centred({ columns, itemWidth, measured, elsewhere }: ListProps & { elsewhere: RefObject<string | null> }) {
  const { hooks, stores } = useScreenHost();
  const categories = hooks.useCatalog((s) => s.categories.movies?.data ?? []);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [sort, setSort] = useState<LibrarySortChoice>(DEFAULT_LIBRARY_SORT);
  const page = hooks.usePagedLibrary('movies', { categoryId, sort }, 100);
  const { gutter } = useSizes();
  const lines = useLines(page.items, columns);
  const height = useHeightRetry('centred', measured, lines.length > 0);
  const list = useRef<FlatList<MasterCard[]>>(null);
  const headerHeight = useRef(0);
  const lineHeight = useRef(0);
  const [onFirstLine, setOnFirstLine] = useState(true);
  const [drawn, setDrawn] = useState(0);

  useEffect(() => {
    void stores.catalog.getState().loadCategories('movies');
  }, [stores]);

  const centre = (index: number) => {
    setOnFirstLine(index === 0);
    if (Math.abs(index - drawn) >= DRAWN_STEP) startTransition(() => setDrawn(index));
    const size = lineHeight.current;
    if (!size || !measured.viewport) return;
    list.current?.scrollToOffset({
      offset: centeredOffset(headerHeight.current + index * size, size, measured.viewport),
      animated: true,
    });
  };
  const headerFocused = () => {
    elsewhere.current = 'the chips or "Sort by"';
    setOnFirstLine(true);
    list.current?.scrollToOffset({ offset: 0, animated: true });
  };
  const choose = (change: () => void) => {
    change();
    setDrawn(0);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const { TVFocusGuideView } = ReactNative;
  // The first line kept drawn above the focus. Higher ones may be missing, and the focus, which moves faster than lines
  // are drawn while a key repeats, would jump over the gap to the top lines, the chips or the top bar.
  const floor = Math.max(0, drawn - DRAWN_AROUND);
  return (
    <TVFocusGuideView
      style={styles.screen}
      testID="list-test-centred-guide"
      // Held Up can outrun the drawn lines, and Down the next page: the focus must not leave the list then.
      trapFocusUp={!onFirstLine}
      trapFocusDown={page.loadingMore}
    >
      <FlatList
        key={height ?? 'flex'}
        ref={list}
        testID="list-test-centred-list"
        style={height === null ? styles.screen : [styles.fixed, { height }]}
        // Android's own focus scrolling off; only `scrollToOffset` moves the list.
        scrollEnabled={false}
        data={lines}
        keyExtractor={(line) => line[0]!.id}
        ListHeaderComponent={
          <View onLayout={(event) => (headerHeight.current = event.nativeEvent.layout.height)}>
            <CenterFocus.Provider value={headerFocused}>
              <View style={{ paddingHorizontal: gutter }}>
                <ChipBar
                  label="Categories"
                  testID="list-test-chips"
                  chips={[
                    { key: 'all', label: 'All', active: categoryId === null, onPress: () => choose(() => setCategoryId(null)) },
                    ...categories.map((category) => ({
                      key: category.id,
                      label: category.name,
                      active: categoryId === category.id,
                      onPress: () => choose(() => setCategoryId(category.id)),
                    })),
                  ]}
                />
              </View>
              <SortBar value={sort} sorts={page.sorts ?? [sort.sort]} onChange={(choice) => choose(() => setSort(choice))} />
            </CenterFocus.Provider>
          </View>
        }
        ListFooterComponent={
          page.loadingMore ? (
            <ActivityIndicator style={styles.more} size="large" color={colors.accent} testID="list-test-more" />
          ) : (
            <View style={styles.bottom} />
          )
        }
        renderItem={({ item, index }) => (
          <View onLayout={(event) => (lineHeight.current ||= event.nativeEvent.layout.height)}>
            <RowFocus.Provider value={() => centre(index)}>
              <TVFocusGuideView testID={`list-test-line-${index}`} trapFocusUp={floor > 0 && index === floor}>
                <Line line={item} index={index} itemWidth={itemWidth} />
              </TVFocusGuideView>
            </RowFocus.Provider>
          </View>
        )}
        onLayout={(event) => (measured.viewport = event.nativeEvent.layout.height)}
        onContentSizeChange={(_width, size) => (measured.content = size)}
        onEndReached={page.loadMore}
        {...LIST_PROPS}
        // In VirtualizedList, not in FlatList's types: keeps these lines drawn whatever is on screen.
        {...(lines.length > 0
          ? {
              additionalRenderRegions: [{ first: floor, last: Math.min(lines.length - 1, drawn + DRAWN_AROUND) }],
            }
          : {})}
      />
    </TVFocusGuideView>
  );
}

/** Version 4: a plain FlatList with `flex: 1` in a tall dialog, the list that came up empty in issue #330. */
function BoxVersion({ onClose }: { onClose(): void }) {
  const rows = useMemo(() => Array.from({ length: BOX_ROWS }, (_, i) => `Row ${i + 1}`), []);
  const measure = useMeasurements('box', 1, () => BOX_ROWS);
  const { measured } = measure;
  const height = useHeightRetry('box', measured, true);
  measured.titles = BOX_ROWS;
  return (
    <Dialog
      title="FlatList in a box"
      tall
      testID="list-test-box-dialog"
      onClose={onClose}
      actions={<FocusButton label="Close" variant="ghost" onPress={onClose} testID="list-test-box-close" />}
    >
      <FlatList
        key={height ?? 'flex'}
        testID="list-test-box-list"
        style={height === null ? styles.boxList : [styles.fixed, { height }]}
        data={rows}
        keyExtractor={(row) => row}
        renderItem={({ item, index }) => (
          <FocusButton
            label={item}
            variant="ghost"
            hasTVPreferredFocus={index === 0}
            onPress={() => undefined}
            onFocus={() => measure.focus(index)}
          />
        )}
        ListHeaderComponent={<View onLayout={() => measure.rows()} />}
        onLayout={(event) => (measured.viewport = event.nativeEvent.layout.height)}
        onContentSizeChange={(_width, size) => (measured.content = size)}
      />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  header: { color: colors.strong, fontSize: 22, fontWeight: '700', marginBottom: 12 },
  line: { flexDirection: 'row', gap: GRID_GAP, marginBottom: 24 },
  boxList: { flex: 1 },
  more: { marginVertical: 24 },
  bottom: { height: 60 },
  fixed: { flexGrow: 0, flexShrink: 0 },
});

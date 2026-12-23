/**
 * TV only, test build only (issue #230, never merged): the movies as poster lines in today's grid and in FlatLists, with
 * what each does under the D-pad written to the Log. No screen of the app changes. Texts are not translated.
 */
import { Dialog, ScreenHostProvider, TitleCard, TitleGrid, useGridColumns, useScreenHost, type ScreenHost } from '@iptv/screens';
import { GRID_GAP } from '@iptv/screens/src/MyListScreen';
import { appLog, errorMessage, type MasterCard } from '@iptv/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { TvMedia } from '../../modules/tv-media';
import { centeredOffset } from '../components/CenterScroll';
import { FocusButton } from '../components/FocusButton';
import { FocusRow, RowFocus } from '../components/FocusRow';
import { createFocusTracker, highest, padTitles, PRESS_WAIT_MS, summaryLines, type Memory } from '../diagnostics/listTest';
import '../screenHost';
import { useRemote } from '../tv/remote';
import { colors, useNavHeight, useSizes } from '../theme';

const VERSIONS = [
  { id: 'grid', label: '1 Grid (today)' },
  { id: 'flat', label: '2 FlatList' },
  { id: 'centred', label: '3 FlatList centred' },
  { id: 'box', label: '4 FlatList in a box' },
] as const;
type Version = (typeof VERSIONS)[number]['id'];

/** Titles a small library is repeated to, and rows of the box. */
const MIN_TITLES = 240;
const BOX_ROWS = 60;
/** A list viewport lower than this shows nothing: the failure of D-094 (2 px) and issue #330. */
const MIN_VIEWPORT = 100;
const RETRY_AFTER_MS = 1500;
const MEMORY_EVERY_MS = 2000;
const LEFT_AFTER_MS = 300;

export function ListTestScreen() {
  const [version, setVersion] = useState<Version>('grid');
  const navH = useNavHeight();
  const { gutter } = useSizes();
  const shown = version === 'box' ? 'grid' : version;
  return (
    <View style={[styles.screen, { paddingTop: navH + 8 }]} testID="list-test-screen">
      <FocusRow style={[styles.bar, { paddingHorizontal: gutter }]}>
        {VERSIONS.map((option, index) => (
          <FocusButton
            key={option.id}
            label={option.label}
            variant={option.id === version ? 'primary' : 'ghost'}
            hasTVPreferredFocus={index === 0}
            onPress={() => setVersion(option.id)}
            testID={`list-test-${option.id}`}
          />
        ))}
      </FocusRow>
      {/* The box lies over the grid's place, with nothing under it, so only one list is measured at a time. */}
      {version === 'box' ? <BoxVersion onClose={() => setVersion('grid')} /> : <Posters key={shown} version={shown} />}
    </View>
  );
}

/** Height, frames, focus and memory of one version, written to the Log when it goes. */
function useMeasurements(version: Version, columns: number, count: () => number) {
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
        measured.tracker.focus(index);
      },
      blur() {
        measured.tracker.blur();
        later(() => measured.tracker.checkLeft(), LEFT_AFTER_MS);
      },
    }),
    [measured, later],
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

/** Versions 1 to 3: the same titles and the same cards, only the list differs. */
function Posters({ version }: { version: 'grid' | 'flat' | 'centred' }) {
  const base = useScreenHost();
  const { columns, itemWidth } = useGridColumns();
  const titles = useRef<MasterCard[]>([]);
  const count = useCallback(() => titles.current.length, []);
  const measure = useMeasurements(version, columns, count);

  // The app's host, with the library repeated when small and the cards' focus followed.
  const host = useMemo<ScreenHost>(() => {
    const usePagedLibrary: ScreenHost['hooks']['usePagedLibrary'] = (...args) => {
      const page = base.hooks.usePagedLibrary(...args);
      const items = useMemo(() => (page.done ? padTitles(page.items, MIN_TITLES) : page.items), [page.done, page.items]);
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
      ) : (
        <Flat version={version} columns={columns} itemWidth={itemWidth} measured={measure.measured} />
      )}
    </ScreenHostProvider>
  );
}

function Header() {
  const { gutter } = useSizes();
  return <Text style={[styles.header, { marginHorizontal: gutter }]}>Movies</Text>;
}

/** Versions 2 and 3: `TitleGrid`'s phone FlatList; 3 also keeps the focused line in the middle (D-094). */
function Flat({
  version,
  columns,
  itemWidth,
  measured,
}: {
  version: 'flat' | 'centred';
  columns: number;
  itemWidth: number;
  measured: { viewport: number | null; content: number | null; fixedHeight: number | null };
}) {
  const page = useScreenHost().hooks.usePagedLibrary('movies', {}, 100);
  const { gutter } = useSizes();
  const lines = useMemo(() => {
    const result: MasterCard[][] = [];
    for (let start = 0; start < page.items.length; start += columns) result.push(page.items.slice(start, start + columns));
    return result;
  }, [page.items, columns]);
  const height = useHeightRetry(version, measured, lines.length > 0);
  const list = useRef<FlatList<MasterCard[]>>(null);
  const headerHeight = useRef(0);
  const lineHeight = useRef(0);
  const centre = (index: number) => {
    const size = lineHeight.current;
    if (!size || !measured.viewport) return;
    list.current?.scrollToOffset({
      offset: centeredOffset(headerHeight.current + index * size, size, measured.viewport),
      animated: true,
    });
  };

  return (
    <FlatList
      key={height ?? 'flex'}
      ref={list}
      testID={`list-test-${version}-list`}
      style={height === null ? styles.screen : [styles.fixed, { height }]}
      // Version 3: Android's own focus scrolling off; only `scrollToOffset` moves the list.
      scrollEnabled={version === 'centred' ? false : undefined}
      data={lines}
      keyExtractor={(line) => line[0]!.id}
      ListHeaderComponent={
        <View onLayout={(event) => (headerHeight.current = event.nativeEvent.layout.height)}>
          <Header />
        </View>
      }
      renderItem={({ item: line, index }) => (
        <View onLayout={(event) => (lineHeight.current ||= event.nativeEvent.layout.height)}>
          <RowFocus.Provider value={version === 'centred' ? () => centre(index) : null}>
            <FocusRow style={[styles.line, { paddingHorizontal: gutter }]}>
              {line.map((item, column) => (
                <TitleCard key={item.id} section="movies" item={item} width={itemWidth} hasTVPreferredFocus={index === 0 && column === 0} />
              ))}
            </FocusRow>
          </RowFocus.Provider>
        </View>
      )}
      onLayout={(event) => (measured.viewport = event.nativeEvent.layout.height)}
      onContentSizeChange={(_width, size) => (measured.content = size)}
      onEndReached={page.loadMore}
      onEndReachedThreshold={1.5}
      scrollEventThrottle={100}
      removeClippedSubviews={false}
      initialNumToRender={3}
      maxToRenderPerBatch={2}
      windowSize={5}
    />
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
  fixed: { flexGrow: 0, flexShrink: 0 },
});

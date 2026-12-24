import { Fragment, startTransition, useCallback, useRef, useState, type ReactNode } from 'react';
// Read through the namespace: React Native Web (desktop) has no TVFocusGuideView, and a named import of it fails there.
import * as ReactNative from 'react-native';
import { FlatList, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { appLog, formatBytes, formatOfflineDate, t } from '@iptv/shared';
import { useHeldKeyView, useTakesFocus, useScreenHost, type DownloadEntry } from './host';
import { FocusRow } from './ui/FocusRow';
import { IconButton } from './ui/IconButton';
import { colors, fonts, radius, useNavHeight, useSizes } from './ui/theme';

/**
 * My Downloads (DECISIONS.md#d-198): each download with its progress and round Play / Pause / Resume / Delete buttons.
 * One screen for TV, phone and desktop. Play is hidden while downloads are blocked (subscription expired or no online
 * check for 30 days, D-050).
 */
export function DownloadsScreen() {
  const { hooks, useDownloads, Page } = useScreenHost();
  const { entries, notes } = useDownloads();
  const access = hooks.useOfflineAccess();
  const sizes = useSizes();

  // Opened from the top nav, the focus stays there, until the first download or its button changes: the new button then
  // takes the focus, which would otherwise be lost with the old one (DECISIONS.md#d-271).
  const takesFocus = useTakesFocus();
  const firstKey = entries[0] && `${entries[0].id}:${firstButton(entries[0])}`;
  const [opened, setOpened] = useState<string>();
  if (opened === undefined && firstKey !== undefined) setOpened(firstKey);
  const askFocus = takesFocus || (opened !== undefined && firstKey !== opened);

  const header = (
    <>
      <Text accessibilityRole="header" style={[styles.title, { fontSize: sizes.pageTitle }]}>
        {t('My Downloads')}
      </Text>
      {notes.map((note) => (
        <Text key={note} style={styles.muted}>
          {note}
        </Text>
      ))}
      {entries.length === 0 ? <Text style={styles.muted}>{t('Movies and episodes you download appear here.')}</Text> : null}
      {entries.length === 0 ? null : !access.allowed ? (
        <Text testID="downloads-access" role="status" style={styles.error}>
          {access.message}
        </Text>
      ) : access.recheckBy ? (
        <Text testID="downloads-access" style={styles.muted}>
          {t('Downloads play offline until {offlineDate}; opening the app online extends this.', {
            offlineDate: formatOfflineDate(access.recheckBy),
          })}
        </Text>
      ) : null}
    </>
  );

  if (Platform.isTV) return <TvDownloads header={header} entries={entries} askFocus={askFocus} playable={access.allowed} />;
  return (
    <Page testID="downloads-screen">
      <View style={[styles.content, { paddingHorizontal: sizes.gutter }]}>
        {header}
        {entries.map((entry, index) => (
          <DownloadItem key={entry.id} entry={entry} first={askFocus && index === 0} playable={access.allowed} />
        ))}
      </View>
    </Page>
  );
}

/** Downloads kept drawn above and below the focused one on TV, and how far the focus moves before they follow. */
const DRAWN_AROUND = 8;
const DRAWN_STEP = 3;

/**
 * TV: the downloads in a FlatList, so only those near the focus are drawn (issue #230, DECISIONS.md#d-275). The focused
 * download is kept in the middle of the screen (D-094) and a held ↑ / ↓ is slowed (D-267).
 *
 * A held key moves the focus faster than downloads are drawn. While there are downloads above or below it, the focus
 * stays in the list (no jump to the top bar), and the first and last downloads kept drawn around the focus stop it, so
 * the focus search never skips the gap to the first downloads, which FlatList always keeps drawn (as in D-266).
 */
function TvDownloads({
  header,
  entries,
  askFocus,
  playable,
}: {
  header: ReactNode;
  entries: DownloadEntry[];
  askFocus: boolean;
  playable: boolean;
}) {
  const { TVFocusGuideView } = ReactNative;
  const HeldKey = useHeldKeyView() ?? Fragment;
  const sizes = useSizes();
  const navH = useNavHeight();
  const list = useRef<FlatList<DownloadEntry>>(null);
  const [focused, setFocused] = useState(0);
  const [drawn, setDrawn] = useState(0);
  const latest = useRef({ drawn, focused: -1 });
  latest.current.drawn = drawn;

  const focusAt = useCallback((index: number) => {
    const before = latest.current.focused;
    // One key press moves one download. More means the focus search skipped some: a TV log must show it.
    if (before >= 0 && Math.abs(index - before) > 1) appLog.warn('focus', `downloads: jumped from ${before} to ${index}`);
    latest.current.focused = index;
    setFocused(index);
    if (Math.abs(index - latest.current.drawn) >= DRAWN_STEP) startTransition(() => setDrawn(index));
    list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
  }, []);

  const floor = Math.max(0, drawn - DRAWN_AROUND);
  const ceiling = Math.min(entries.length - 1, drawn + DRAWN_AROUND);
  return (
    <TVFocusGuideView
      style={styles.screen}
      testID="downloads-screen"
      trapFocusUp={focused > 0}
      trapFocusDown={focused < entries.length - 1}
    >
      {/* Wraps the whole list: the slowing needs one view that sees every repeat of the held key. */}
      <HeldKey {...(HeldKey === Fragment ? {} : { style: styles.screen })}>
        <FlatList
          ref={list}
          testID="downloads-list"
          style={styles.screen}
          contentContainerStyle={[styles.content, { paddingTop: navH + 24, paddingHorizontal: sizes.gutter, paddingBottom: 60 }]}
          // Android's own focus scrolling off; only `scrollToIndex` moves the list (D-094).
          scrollEnabled={false}
          data={entries}
          extraData={`${floor}-${ceiling}-${askFocus}-${playable}`}
          keyExtractor={(entry) => entry.id}
          ListHeaderComponent={<View style={styles.content}>{header}</View>}
          renderItem={({ item, index }) => (
            <TVFocusGuideView trapFocusUp={floor > 0 && index === floor} trapFocusDown={ceiling < entries.length - 1 && index === ceiling}>
              <DownloadItem entry={item} first={askFocus && index === 0} playable={playable} onFocus={() => focusAt(index)} />
            </TVFocusGuideView>
          )}
          onScrollToIndexFailed={() => undefined}
          removeClippedSubviews={false}
          initialNumToRender={6}
          maxToRenderPerBatch={4}
          windowSize={5}
          // In VirtualizedList, not in FlatList's types: keeps the downloads around the focus drawn, wherever the list is.
          {...(entries.length > 0 ? { additionalRenderRegions: [{ first: floor, last: ceiling }] } : {})}
        />
      </HeldKey>
    </TVFocusGuideView>
  );
}

/** Which button an entry's row starts with. */
const firstButton = (entry: DownloadEntry) =>
  entry.state === 'completed' ? 'play' : entry.state === 'downloading' || entry.state === 'queued' ? 'pause' : 'resume';

function DownloadItem({
  entry,
  first,
  playable,
  onFocus,
}: {
  entry: DownloadEntry;
  first: boolean;
  playable: boolean;
  /** TV: one of its buttons got the focus. */
  onFocus?(): void;
}) {
  const percent = Math.round(entry.progress * 100);
  const { title } = entry;
  const [poster, setPoster] = useState(entry.posterUrl ?? entry.posterFallback ?? null);
  const status = {
    completed: t('Downloaded · {size}', { size: formatBytes(entry.bytesDownloaded) }),
    downloading: t('Downloading {percent}%', { percent }),
    queued: t('Waiting…'),
    paused: t('Paused {percent}%', { percent }),
    failed: entry.error ?? t('Download failed'),
    unknown: '',
  }[entry.state];

  return (
    <View style={styles.item} role="article" accessibilityLabel={title} testID={`download-${entry.id}`}>
      {poster ? (
        <Image
          source={{ uri: poster }}
          style={styles.art}
          onError={() => setPoster((now) => (now !== entry.posterFallback ? (entry.posterFallback ?? null) : null))}
        />
      ) : (
        <View style={styles.art} />
      )}
      <View style={styles.info}>
        <Text style={styles.name}>{title}</Text>
        {entry.subtitle ? <Text style={styles.muted}>{entry.subtitle}</Text> : null}
        <Text style={[entry.state === 'failed' ? styles.error : styles.muted, styles.status]}>{status}</Text>
        {entry.state !== 'completed' ? (
          <View style={styles.bar}>
            <View style={[styles.barValue, { width: `${percent}%` }]} />
          </View>
        ) : null}
      </View>
      <FocusRow style={styles.actions}>
        {entry.state === 'completed' ? (
          playable ? (
            <IconButton
              icon="play"
              label={t('Play {title}', { title })}
              hasTVPreferredFocus={first}
              testID={`download-play-${entry.id}`}
              onFocus={onFocus}
              onPress={entry.play}
            />
          ) : null
        ) : entry.state === 'downloading' || entry.state === 'queued' ? (
          <IconButton
            icon="pause"
            label={t('Pause {title}', { title })}
            hasTVPreferredFocus={first}
            testID={`download-pause-${entry.id}`}
            onFocus={onFocus}
            onPress={entry.pause}
          />
        ) : (
          <IconButton
            icon="download"
            label={t('Resume {title}', { title })}
            hasTVPreferredFocus={first}
            testID={`download-resume-${entry.id}`}
            onFocus={onFocus}
            onPress={entry.resume}
          />
        )}
        <IconButton
          icon="trash"
          label={t('Delete {title}', { title })}
          testID={`download-delete-${entry.id}`}
          onFocus={onFocus}
          onPress={entry.remove}
        />
      </FocusRow>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { gap: 12 },
  title: { color: colors.strong, fontWeight: '700', marginBottom: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 12, borderRadius: radius, backgroundColor: colors.surface },
  art: { width: 90, aspectRatio: 2 / 3, borderRadius: radius, backgroundColor: '#333' },
  info: { flex: 1 },
  name: { color: colors.strong, fontSize: fonts.body, fontWeight: '700', marginBottom: 4 },
  status: { marginTop: 6 },
  bar: { height: 4, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.2)' },
  barValue: { height: 4, backgroundColor: colors.accent },
  muted: { color: colors.muted, fontSize: fonts.body },
  error: { color: colors.warning, fontSize: 14.4 },
  actions: { flexDirection: 'row', gap: 8 },
});

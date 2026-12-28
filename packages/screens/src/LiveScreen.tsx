import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ViewInstance } from 'react-native';
import {
  EPG_SLOT_MS,
  floorToSlot,
  formatProgrammeTime,
  liveTarget,
  catchupMode,
  catchupTarget,
  programmeAt,
  programmeProgress,
  canRemind,
  useEpgGuide,
  useNow,
  type EpgListing,
  type LiveChannel,
  type PlayTarget,
  t,
  formatGuideTimeWithDate,
} from '@iptv/shared';
import { useScreenHost, type ScreenHost } from './host';
import { CenteringScrollView, CenterFocus, useCenterFocus, useCenterPage, type Measurable } from './ui/CenterScroll';
import { Loading } from './ui/Feedback';
import { FocusButton } from './ui/FocusButton';
import { VideoPreview } from './VideoPreview';
import { moveFocus, useFocusGrid } from './ui/focusGrid';
import { colors, fonts, radius, useCompact, useNavHeight, useSizes, spacing } from './ui/theme';
import { nextFocus } from './ui/focus';

/** Same 3-hour window as the web guide (DECISIONS.md#d-088). */
const HOURS = 3;
const STEP_MS = 2 * EPG_SLOT_MS;
// A day back, for channels with recordings (issue #226).
const MIN_BACK_MS = 24 * 3600_000;
const MAX_AHEAD_MS = 46 * 3600_000;

/** Desktop: no remote, so nothing to listen to. */
const noRemote: NonNullable<ScreenHost['useRemote']> = () => {};

function play(host: ScreenHost, target: PlayTarget) {
  host.play(target);
}

/** Compact category item for the left sidebar. */
interface CategoryItemProps {
  testID?: string;
  label: string;
  /** Unknown until counted: no total is shown then (not a misleading 0). */
  count: number | undefined;
  active: boolean;
  onPress(): void;
  focusRef?: (view: ViewInstance | null) => void;
  nextFocusUp?: ViewInstance;
  nextFocusDown?: ViewInstance;
  onFocus?(): void;
  onBlur?(): void;
  isFavorites?: boolean;
}

function CategoryItem({
  testID,
  label,
  count,
  active,
  onPress,
  focusRef,
  nextFocusUp,
  nextFocusDown,
  onFocus,
  onBlur,
  isFavorites,
}: CategoryItemProps) {
  const [focused, setFocused] = useState(false);
  const centerFocus = useCenterFocus();
  const self = useRef<ViewInstance | null>(null);
  const ref = useCallback(
    (view: ViewInstance | null) => {
      self.current = view;
      focusRef?.(view);
    },
    [focusRef],
  );
  return (
    <Pressable
      ref={ref}
      testID={testID}
      accessibilityRole="tab"
      aria-selected={active}
      accessibilityLabel={label}
      onPress={onPress}
      nextFocusUp={nextFocus(nextFocusUp)}
      nextFocusDown={nextFocus(nextFocusDown)}
      onFocus={() => {
        setFocused(true);
        centerFocus?.(self.current as unknown as Measurable);
        onFocus?.();
      }}
      onBlur={() => {
        setFocused(false);
        onBlur?.();
      }}
      style={[styles.categoryItem, active && styles.categoryItemActive, focused && styles.categoryItemFocused]}
    >
      <View style={styles.categoryItemContent}>
        <View style={styles.categoryItemMain}>
          {isFavorites && <Text style={styles.favoritesIcon}>♥</Text>}
          <Text style={[styles.categoryItemLabel, active && styles.categoryItemLabelActive]}>{label}</Text>
        </View>
        {count !== undefined && (
          <Text style={[styles.categoryItemCount, active && styles.categoryItemCountActive]}>{t('Total: {count}', { count })}</Text>
        )}
      </View>
    </Pressable>
  );
}

/** Left sidebar: categories/groups with channel counts. */
interface CategoryListProps {
  categories: { id: string; name: string }[];
  categoryId: string | null;
  onChoose(id: string | null): void;
  navUp: ViewInstance | undefined;
  /** Channel counts per category ID: counted in one query when the screen opens, or learned as categories load. */
  categoryCounts: Map<string, number>;
  /** How many favourite channels the profile has. */
  favoritesCount: number;
}

function CategoryList({ categories, categoryId, onChoose, navUp, categoryCounts, favoritesCount }: CategoryListProps) {
  const host = useScreenHost();
  const useRemote = host.useRemote ?? noRemote;
  const grid = useFocusGrid();
  const focused = useRef<number | null>(null);
  // Add "Favorites" as virtual category (removed "All channels" per user feedback)
  const items = useMemo(
    () => [
      { id: 'favorites' as const, name: t('Favorites'), isFavorites: true },
      ...categories.map((c) => ({ id: c.id, name: c.name, isFavorites: false })),
    ],
    [categories],
  );
  const last = items.length - 1;

  useRemote(({ key, action }) => {
    if ((key !== 'channelUp' && key !== 'channelDown') || action === 'up' || focused.current === null) return;
    const page = Math.max(1, Math.floor(300 / 50) - 1);
    const target = Math.max(0, Math.min(last, focused.current + (key === 'channelDown' ? page : -page)));
    moveFocus(grid.at(String(target)));
  });

  return (
    <CenteringScrollView
      onlyCentering
      style={styles.categoriesColumn}
      accessibilityLabel={t('Channel categories')}
      testID="live-categories"
    >
      {items.map((item, index) => {
        const count = item.id === 'favorites' ? favoritesCount : categoryCounts.get(item.id);
        const active = categoryId === (item.id === 'favorites' ? 'favorites' : item.id);
        return (
          <CategoryItem
            key={item.id}
            testID={`live-category-${index}`}
            label={item.name}
            count={count}
            active={active}
            isFavorites={item.isFavorites}
            onPress={() => onChoose(item.id === 'favorites' ? 'favorites' : item.id)}
            focusRef={grid.ref(String(index))}
            nextFocusUp={index === 0 ? navUp : grid.at(String(index - 1))}
            nextFocusDown={grid.at(String(Math.min(index + 1, last)))}
            onFocus={() => (focused.current = index)}
            onBlur={() => {
              if (focused.current === index) focused.current = null;
            }}
          />
        );
      })}
    </CenteringScrollView>
  );
}

/** Middle column: dense channel list with logo, name, channel number badge. Virtualized for performance. */
interface ChannelListProps {
  /** The list shown is Favorites. */
  inFavorites: boolean;
  channels: LiveChannel[];
  selectedChannelId: string | null;
  previewPrimed: boolean;
  onPlayChannel(channel: LiveChannel): void;
  onPrimePreview(channel: LiveChannel): void;
  navUp?: ViewInstance;
}

/** Memoized channel item to prevent re-renders when parent updates. */
const ChannelItem = memo(function ChannelItem({
  channel,
  index,
  active,
  previewPrimed,
  onPlayChannel,
  onPrimePreview,
  onFocus,
  onBlur,
  focusRef,
  nextFocusUp,
  nextFocusDown,
}: {
  channel: LiveChannel;
  index: number;
  active: boolean;
  previewPrimed: boolean;
  onPlayChannel(channel: LiveChannel): void;
  onPrimePreview(channel: LiveChannel): void;
  onFocus(index: number, channel: LiveChannel): void;
  onBlur(index: number, channelId: string): void;
  focusRef: (view: ViewInstance | null) => void;
  nextFocusUp: ViewInstance | undefined;
  nextFocusDown: ViewInstance | undefined;
}) {
  const [focused, setFocused] = useState(false);
  const centerFocus = useCenterFocus();
  const self = useRef<ViewInstance | null>(null);
  const ref = useCallback(
    (view: ViewInstance | null) => {
      self.current = view;
      focusRef?.(view);
    },
    [focusRef],
  );
  return (
    <Pressable
      key={channel.id}
      ref={ref}
      testID={`live-channel-${index}`}
      accessibilityRole="button"
      accessibilityLabel={t('Watch {name}', { name: channel.name })}
      onPress={() => {
        if (active && previewPrimed) {
          onPlayChannel(channel);
        } else {
          onPrimePreview(channel);
        }
      }}
      onFocus={() => {
        setFocused(true);
        centerFocus?.(self.current as unknown as Measurable);
        onFocus(index, channel);
      }}
      onBlur={() => {
        setFocused(false);
        onBlur(index, channel.id);
      }}
      nextFocusUp={nextFocus(nextFocusUp)}
      nextFocusDown={nextFocus(nextFocusDown)}
      style={[styles.channelItem, active && styles.channelItemActive, focused && styles.channelItemFocused]}
    >
      {channel.logoUrl ? (
        <Image source={{ uri: channel.logoUrl }} style={styles.channelLogo} resizeMode="contain" />
      ) : (
        <View style={styles.channelLogoPlaceholder} />
      )}
      <Text style={[styles.channelName, active && styles.channelNameActive]} numberOfLines={1}>
        {channel.name}
      </Text>
      {channel.number != null && (
        <View style={styles.channelNumberBadge}>
          <Text style={styles.channelNumberText}>{channel.number}</Text>
        </View>
      )}
    </Pressable>
  );
});

/** TV channel lines: only lines near focus are mounted, like TvLines in TitleGrid. */
const CHANNEL_MOUNTED_AROUND = 8;
const CHANNEL_WINDOW_EDGE = 3;

function TvChannelLines({
  channels,
  selectedChannelId,
  previewPrimed,
  onPlayChannel,
  onPrimePreview,
  onFocus,
  onBlur,
  navUp,
  grid,
  favoriteIds,
  onFavorite,
}: {
  favoriteIds: ReadonlySet<string>;
  /** Hold OK: adds the channel to the favorites or removes it. */
  onFavorite(index: number, channel: LiveChannel): void;
  channels: LiveChannel[];
  selectedChannelId: string | null;
  previewPrimed: boolean;
  onPlayChannel(channel: LiveChannel): void;
  onPrimePreview(channel: LiveChannel): void;
  onFocus(index: number, channel: LiveChannel): void;
  onBlur(index: number, channelId: string): void;
  navUp?: ViewInstance;
  grid: ReturnType<typeof useFocusGrid>;
}) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { TVFocusGuideView } = require('react-native');
  const [windowCenter, setWindowCenter] = useState(0);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [lineHeight, setLineHeight] = useState(0);
  const [onFirstLine, setOnFirstLine] = useState(true);
  // How many channels there were when the focus reached the last one (0: not on it).
  const [endedAt, setEndedAt] = useState(0);
  const page = useCenterPage();
  const blockY = useRef(0);
  const count = channels.length;

  const latest = useRef({ page, lineHeight, windowCenter, count });
  latest.current = { page, lineHeight, windowCenter, count };

  const focusLine = useCallback((index: number) => {
    const now = latest.current;
    if (now.page && now.lineHeight) now.page.centerAt(blockY.current + index * now.lineHeight, now.lineHeight);
    setOnFirstLine(index === 0);
    setEndedAt(index === now.count - 1 ? now.count : 0);
    if (Math.abs(index - now.windowCenter) > CHANNEL_MOUNTED_AROUND - CHANNEL_WINDOW_EDGE) {
      startTransition(() => setWindowCenter(index));
    }
  }, []);

  const measureFirst = useCallback(
    (event: { nativeEvent: { layout: { height: number } } }) => setLineHeight((known) => known || event.nativeEvent.layout.height),
    [],
  );

  const renderLine = useCallback(
    (lineChannels: LiveChannel[], lineIndex: number) => (
      <View key={lineChannels[0]!.id} style={styles.channelLine}>
        {lineChannels.map((channel, colIndex) => {
          const index = lineIndex * 1 + colIndex; // single column, so index = lineIndex
          const active = selectedChannelId === channel.id;
          const focused = focusedIndex === index;
          const favorite = favoriteIds.has(channel.id);
          return (
            <Pressable
              key={channel.id}
              testID={`live-channel-${index}`}
              accessibilityRole="button"
              accessibilityLabel={[t('Watch {name}', { name: channel.name }), favorite ? t('favorite') : null].filter(Boolean).join(', ')}
              onPress={() => {
                if (active && previewPrimed) {
                  onPlayChannel(channel);
                } else {
                  onPrimePreview(channel);
                }
              }}
              // Remotes without colour keys (Chromecast): OK held, DECISIONS.md#d-268. The release does not press.
              onLongPress={() => onFavorite(index, channel)}
              onFocus={() => {
                setFocusedIndex(index);
                // Moves the mounted window and scrolls the list along with the focus.
                focusLine(index);
                onFocus(index, channel);
              }}
              onBlur={() => {
                if (focusedIndex === index) setFocusedIndex(null);
                onBlur(index, channel.id);
              }}
              ref={grid.ref(String(index))}
              nextFocusUp={nextFocus(index === 0 ? navUp : grid.at(String(index - 1)))}
              nextFocusDown={nextFocus(grid.at(String(Math.min(index + 1, count - 1))))}
              // The line is a row: without flex the item shrinks to its content and the name (flex: 1) gets no width.
              style={[styles.channelItem, styles.channelLineItem, active && styles.channelItemActive, focused && styles.channelItemFocused]}
            >
              {channel.logoUrl ? (
                <Image source={{ uri: channel.logoUrl }} style={styles.channelLogo} resizeMode="contain" />
              ) : (
                <View style={styles.channelLogoPlaceholder} />
              )}
              <Text style={[styles.channelName, active && styles.channelNameActive]} numberOfLines={1}>
                {channel.name}
              </Text>
              {favorite && <Text style={styles.favoritesIcon}>♥</Text>}
              {channel.number != null && (
                <View style={styles.channelNumberBadge}>
                  <Text style={styles.channelNumberText}>{channel.number}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    ),
    [
      selectedChannelId,
      previewPrimed,
      onPlayChannel,
      onPrimePreview,
      onFocus,
      onBlur,
      focusLine,
      navUp,
      grid,
      count,
      focusedIndex,
      favoriteIds,
      onFavorite,
    ],
  );

  // Single column: each "line" is one channel
  const lines = useMemo(() => {
    const result: LiveChannel[][] = [];
    for (let i = 0; i < channels.length; i++) {
      result.push([channels[i]!]);
    }
    return result;
  }, [channels]);

  return (
    <TVFocusGuideView
      testID="live-channels-lines"
      trapFocusUp={Platform.isTV && !onFirstLine}
      trapFocusDown={Platform.isTV && endedAt !== count}
      onLayout={(event: { nativeEvent: { layout: { y: number } } }) => (blockY.current = event.nativeEvent.layout.y)}
    >
      <CenterFocus.Provider value={null}>
        {lines.map((line, index) => (
          <View
            key={line[0]!.id}
            testID={`live-channel-line-${index}`}
            style={lineHeight ? { height: lineHeight } : undefined}
            onLayout={index === 0 && !lineHeight ? measureFirst : undefined}
          >
            {/* Until the first line is measured only the first window is drawn, not the whole category (thousands of channels).
                No line stays mounted far from the focus, not even the first: a held key would skip to it (DECISIONS.md#d-269). */}
            {Math.abs(index - Math.min(windowCenter, count - 1)) <= CHANNEL_MOUNTED_AROUND
              ? renderLine(line, index)
              : lineHeight > 0 && <View testID={`live-channel-spacer-${index}`} style={{ height: lineHeight }} />}
          </View>
        ))}
      </CenterFocus.Provider>
    </TVFocusGuideView>
  );
}

function ChannelList({ channels, selectedChannelId, previewPrimed, onPlayChannel, onPrimePreview, navUp, inFavorites }: ChannelListProps) {
  const host = useScreenHost();
  const favorites = host.hooks.useFavoriteChannels();
  const favoriteIds = useMemo(() => new Set(favorites.map((c) => c.id)), [favorites]);
  const useRemote = host.useRemote ?? noRemote;
  const grid = useFocusGrid();
  const focused = useRef<number | null>(null);
  const last = channels.length - 1;

  useRemote(({ key, action }) => {
    if ((key !== 'channelUp' && key !== 'channelDown') || action === 'up' || focused.current === null) return;
    const page = Math.max(1, Math.floor(300 / 50) - 1);
    const target = Math.max(0, Math.min(last, focused.current + (key === 'channelDown' ? page : -page)));
    moveFocus(grid.at(String(target)));
  });

  const onFocus = useCallback(
    (index: number, channel: LiveChannel) => {
      focused.current = index;
      host.focusLiveChannel?.({
        id: channel.id,
        name: channel.name,
        logoUrl: channel.logoUrl,
        categoryId: channel.categoryId,
        number: channel.number,
      });
    },
    [host],
  );

  const onBlur = useCallback(
    (index: number, channelId: string) => {
      if (focused.current === index) {
        focused.current = null;
        host.blurLiveChannel?.(channelId);
      }
    },
    [host],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: LiveChannel; index: number }) => {
      const active = selectedChannelId === item.id;
      return (
        <ChannelItem
          channel={item}
          index={index}
          active={active}
          previewPrimed={previewPrimed}
          onPlayChannel={onPlayChannel}
          onPrimePreview={onPrimePreview}
          onFocus={onFocus}
          onBlur={onBlur}
          focusRef={grid.ref(String(index))}
          nextFocusUp={index === 0 ? navUp : grid.at(String(index - 1))}
          nextFocusDown={grid.at(String(Math.min(index + 1, last)))}
        />
      );
    },
    [selectedChannelId, previewPrimed, onPlayChannel, onPrimePreview, onFocus, onBlur, grid, navUp, last],
  );

  // In Favorites a removed channel leaves the list with the focus on it: the channel that takes its place gets it.
  const refocus = useRef<number | null>(null);
  const onFavorite = useCallback(
    (index: number, channel: LiveChannel) => {
      if (inFavorites) refocus.current = index;
      host.hooks.toggleFavoriteLiveChannel(channel);
    },
    [host, inFavorites],
  );
  useEffect(() => {
    if (refocus.current === null || !channels.length) return;
    moveFocus(grid.at(String(Math.min(refocus.current, last))));
    refocus.current = null;
  }, [channels, grid, last]);

  // TV: use TvChannelLines virtualization (like TitleGrid's TvLines). onlyCentering: a ScrollView that scrolls by
  // itself can take the focus, and a held key then leaves the list (DECISIONS.md#d-269).
  if (Platform.isTV) {
    return (
      <CenteringScrollView
        onlyCentering
        style={styles.channelColumn}
        testID="live-channels"
        accessibilityLabel={t('Channel list')}
        showsVerticalScrollIndicator={false}
      >
        <TvChannelLines
          channels={channels}
          selectedChannelId={selectedChannelId}
          previewPrimed={previewPrimed}
          onPlayChannel={onPlayChannel}
          onPrimePreview={onPrimePreview}
          onFocus={onFocus}
          onBlur={onBlur}
          navUp={navUp}
          grid={grid}
          favoriteIds={favoriteIds}
          onFavorite={onFavorite}
        />
      </CenteringScrollView>
    );
  }

  // Phone/Desktop: FlatList virtualization
  return (
    <FlatList
      style={styles.channelColumn}
      testID="live-channels"
      accessibilityLabel={t('Channel list')}
      data={channels}
      keyExtractor={(channel) => channel.id}
      renderItem={renderItem}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={100}
      removeClippedSubviews={false}
      initialNumToRender={20}
      maxToRenderPerBatch={20}
      windowSize={11}
      // No getItemLayout: rows are measured. A fixed guess (56 px for ~48 px rows) made the list skip and leave gaps.
    />
  );
}

/** EPG programme card for the vertical schedule list. */
interface EpgProgrammeCardProps {
  programme: EpgListing;
  channel: LiveChannel;
  now: number;
  isCurrent: boolean;
  isSelected: boolean;
  onPress(): void;
  onFocus(): void;
  /** Plays the programme on now from its start, from the provider's recordings. */
  onRestart(): void;
}

function EpgProgrammeCard({ programme, channel, now, isCurrent, isSelected, onPress, onFocus, onRestart }: EpgProgrammeCardProps) {
  const host = useScreenHost();
  const catchup = useMemo(() => catchupMode(channel, programme, now), [channel, programme, now]);
  const progress = useMemo(() => programmeProgress(programme, now), [programme, now]);
  const past = useMemo(() => Date.parse(programme.end) <= now, [programme.end, now]);
  const reminders = host.hooks.useReminders();
  const reminded = useMemo(() => reminders.has(channel.id, programme.start), [reminders, channel.id, programme.start]);

  const remindable = canRemind(programme, now);
  const restartable = catchup === 'restart';
  const toggleReminder = () => {
    if (!remindable) return;
    if (!reminded) host.allowReminders?.();
    reminders.toggle(channel, programme);
  };

  const card = (
    <Pressable
      testID={`epg-programme-${programme.start}`}
      accessibilityRole={isCurrent ? 'button' : undefined}
      accessibilityLabel={`${programme.title}, ${formatProgrammeTime(programme)}`}
      onPress={onPress}
      // TV: OK held on a programme that has not started sets or clears its reminder (issue #239, DECISIONS.md#d-184);
      // on the one on now it plays it from the start (issue #413).
      onLongPress={Platform.isTV ? (remindable ? toggleReminder : restartable ? onRestart : undefined) : undefined}
      onFocus={onFocus}
      style={[styles.epgCard, isCurrent && styles.epgCardCurrent, isSelected && styles.epgCardSelected, past && styles.epgCardPast]}
    >
      <View style={styles.epgCardHeader}>
        <View style={styles.epgCardTitleRow}>
          {isCurrent && <Text style={styles.liveBadge}>{'●'}</Text>}
          {catchup === 'past' && <Text style={styles.catchupBadge}>↺</Text>}
          {reminded && <Text style={styles.reminderBadge}>🔔</Text>}
          <Text style={[styles.epgCardTitle, isCurrent && styles.epgCardTitleCurrent]} numberOfLines={1}>
            {programme.title}
          </Text>
        </View>
        <View style={styles.epgCardTimeRow}>
          <Text style={styles.epgCardTime}>
            {formatGuideTimeWithDate(Date.parse(programme.start))}
            {past ? ` – ${formatGuideTimeWithDate(Date.parse(programme.end))}` : ''}
          </Text>
        </View>
      </View>
      {isCurrent && (
        <View style={styles.epgProgressContainer}>
          <View style={styles.epgProgressBar}>
            <View style={[styles.epgProgressFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
          <View style={styles.epgProgressTimes}>
            <Text style={styles.epgProgressTime} testID="epg-progress-start">
              {formatGuideTimeWithDate(Date.parse(programme.start))}
            </Text>
            <Text style={styles.epgProgressTime} testID="epg-progress-end">
              {formatGuideTimeWithDate(Date.parse(programme.end))}
            </Text>
          </View>
        </View>
      )}
      {!isCurrent && programme.description && (
        <Text style={styles.epgCardDescription} numberOfLines={2}>
          {programme.description}
        </Text>
      )}
      {Platform.isTV && isSelected && remindable && (
        <Text style={styles.epgCardHint}>{reminded ? t('Hold OK to cancel the reminder') : t('Hold OK for a reminder')}</Text>
      )}
      {Platform.isTV && isSelected && restartable && <Text style={styles.epgCardHint}>{t('Hold OK to watch from the start')}</Text>}
    </Pressable>
  );

  // Phone and desktop: the card's button sits under it, not inside it (no button in a button). The programme on now
  // always has it: on phones a tap on its card plays it live straight away, so it is never "chosen".
  if (Platform.isTV || !(restartable || (isSelected && remindable))) return card;
  return (
    <View>
      {card}
      {restartable ? (
        <FocusButton
          testID="guide-restart"
          label={t('From the start')}
          variant="secondary"
          style={styles.remindButton}
          onPress={onRestart}
        />
      ) : (
        <FocusButton
          testID="guide-remind"
          label={reminded ? t('Cancel reminder') : t('Remind me')}
          variant="secondary"
          style={styles.remindButton}
          onPress={toggleReminder}
        />
      )}
    </View>
  );
}

/** Right column: Video preview + EPG schedule list. */
function VideoAndEpg({
  selectedChannel,
  selectedProgramme,
  epgGuide,
  now,
  categoryName,
  onSelectProgramme,
  onPlayChannel,
  _from,
  setFrom,
  canEarlier,
  canLater,
  previewPrimed,
  onPreviewStandby,
  typedNumber,
  isFavorite,
}: {
  isFavorite: boolean;
  selectedChannel: LiveChannel | null;
  selectedProgramme: EpgListing | null;
  epgGuide: ReturnType<typeof useEpgGuide>;
  now: number;
  categoryName: string;
  onSelectProgramme(programme: EpgListing | null): void;
  onPlayChannel(target: LiveChannel | PlayTarget): void;
  _from: number;
  setFrom: (from: number | ((prev: number) => number)) => void;
  canEarlier: boolean;
  canLater: boolean;
  previewPrimed: boolean;
  onPreviewStandby(): void;
  typedNumber: string;
}) {
  const host = useScreenHost();
  const row = useMemo(() => epgGuide.rows.find((r) => r.channel.id === selectedChannel?.id), [epgGuide.rows, selectedChannel]);
  const programmes = useMemo(() => row?.programmes ?? [], [row]);
  const isCatchup = selectedProgramme && selectedChannel?.hasCatchup && catchupMode(selectedChannel, selectedProgramme, now) === 'past';

  // Find the currently airing programme index to auto-scroll to it
  const currentProgrammeIndex = useMemo(() => {
    return programmes.findIndex((p) => Date.parse(p.start) <= now && now < Date.parse(p.end));
  }, [programmes, now]);

  const flatListRef = useRef<FlatList<EpgListing> | null>(null);
  const flatListMounted = useRef(false);

  // Auto-scroll to current programme when programmes or channel changes
  useEffect(() => {
    if (currentProgrammeIndex >= 0 && flatListRef.current && flatListMounted.current) {
      flatListRef.current.scrollToIndex({ index: currentProgrammeIndex, animated: false });
    }
  }, [currentProgrammeIndex, programmes.length, selectedChannel]);

  // Track FlatList mount state
  const setFlatListRef = useCallback((ref: FlatList<EpgListing> | null) => {
    flatListRef.current = ref;
    flatListMounted.current = !!ref;
  }, []);

  const renderProgramme = useCallback(
    ({ item: programme }: { item: EpgListing }) => {
      const isCurrent = Date.parse(programme.start) <= now && now < Date.parse(programme.end);
      const isSelected = selectedProgramme?.start === programme.start;
      return (
        <EpgProgrammeCard
          key={programme.start}
          programme={programme}
          channel={selectedChannel!}
          now={now}
          isCurrent={isCurrent}
          isSelected={isSelected}
          onPress={() => {
            if (isCurrent) onPlayChannel(selectedChannel!);
            else onSelectProgramme(programme);
          }}
          onFocus={() => onSelectProgramme(programme)}
          onRestart={() => onPlayChannel(catchupTarget(selectedChannel!, programme))}
        />
      );
    },
    [now, selectedProgramme, selectedChannel, onPlayChannel, onSelectProgramme],
  );

  return (
    <View style={styles.videoEpgColumn} testID="video-epg-column">
      <VideoPreview
        channel={selectedChannel}
        _programme={selectedProgramme}
        categoryName={categoryName}
        onPlay={() => selectedChannel && onPlayChannel(selectedChannel)}
        catchupOnPlay={
          isCatchup
            ? () => {
                if (selectedChannel) onPlayChannel(catchupTarget(selectedChannel, selectedProgramme));
              }
            : undefined
        }
        primed={previewPrimed}
        onStandby={onPreviewStandby}
        typedNumber={typedNumber}
      />
      <View style={styles.epgHeader}>
        {canEarlier && (
          <Pressable
            testID="guide-earlier"
            accessibilityRole="button"
            accessibilityLabel={t('Earlier')}
            onPress={() => setFrom((prev: number) => prev - STEP_MS)}
            style={styles.guideNavButton}
          >
            <Text>{'◀ ' + t('Earlier')}</Text>
          </Pressable>
        )}
        {/* TV uses the remote's Red key (D-154), so the D-pad has no extra stop here. */}
        {!Platform.isTV && selectedChannel && (
          <Pressable
            testID="preview-favorite"
            accessibilityRole="button"
            accessibilityLabel={
              isFavorite
                ? t('Remove {name} from favorites', { name: selectedChannel.name })
                : t('Add {name} to favorites', { name: selectedChannel.name })
            }
            onPress={() => host.hooks.toggleFavoriteLiveChannel(selectedChannel)}
            style={styles.guideNavButton}
          >
            <Text style={isFavorite && styles.favoritesIcon}>{(isFavorite ? '♥ ' : '♡ ') + t('Favorite')}</Text>
          </Pressable>
        )}
        {canLater && (
          <Pressable
            testID="guide-later"
            accessibilityRole="button"
            accessibilityLabel={t('Later')}
            onPress={() => setFrom((prev: number) => prev + STEP_MS)}
            style={styles.guideNavButton}
          >
            <Text>{t('Later') + ' ▶'}</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.epgSchedule} testID="epg-schedule">
        {programmes.length === 0 ? (
          <View style={styles.epgEmpty}>
            <Text style={styles.epgEmptyText}>{t('No programme information for this channel')}</Text>
          </View>
        ) : (
          <FlatList
            ref={setFlatListRef}
            data={programmes}
            keyExtractor={(p) => p.start}
            renderItem={renderProgramme}
            // Cards differ in height (progress bar, description), so they are measured; a far index scrolls in two steps.
            onScrollToIndexFailed={({ index, averageItemLength }) => {
              flatListRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
              setTimeout(() => flatListRef.current?.scrollToIndex({ index, animated: false }), 50);
            }}
            initialNumToRender={10}
            maxToRenderPerBatch={5}
            windowSize={5}
            removeClippedSubviews={false}
            scrollEventThrottle={100}
            ListEmptyComponent={
              <View style={styles.epgEmpty}>
                <Text style={styles.epgEmptyText}>{t('No programme information for this channel')}</Text>
              </View>
            }
          />
        )}
      </View>
    </View>
  );
}

/**
 * Three-column Live TV guide:
 * Left: Categories sidebar
 * Middle: Channel list
 * Right: Video preview + EPG schedule
 */
export function LiveScreen() {
  const host = useScreenHost();
  const useRemote = host.useRemote ?? noRemote;
  const categories = host.hooks.useCatalog((s) => s.categories.live?.data ?? []);
  // Loaded, or failed: either way the screen stops waiting for a category to choose.
  const categoriesLoaded = host.hooks.useCatalog((s) => s.categories.live?.status === 'success' || s.categories.live?.status === 'error');
  const storedCategoryId = host.useCategory();
  const now = useNow();
  const favoriteChannels = host.hooks.useFavoriteChannels();
  const [from, setFrom] = useState<number>(() => floorToSlot(Date.now()));
  const [selectedProgramme, setSelectedProgramme] = useState<EpgListing | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<LiveChannel | null>(null);
  const channelSelectionInitialized = useRef(false);
  const [previewPrimed, setPreviewPrimed] = useState(false);
  // The channels on screen and the category they belong to: a list of another category is never shown (issue: stale list).
  const [loadedChannels, setLoadedChannels] = useState<{ categoryId: string; channels: LiveChannel[] } | null>(null);
  // Channel counts the screen learned by loading a category (without a database there is no count query).
  const [learnedCounts, setLearnedCounts] = useState<Map<string, number>>(() => new Map());
  const countedCategories = host.hooks.useCatalog((s) => s.liveCounts?.live?.data ?? null);
  const sizes = useSizes();
  const navH = useNavHeight();
  const { height: windowHeight } = useWindowDimensions();
  const nowSlot = floorToSlot(now);
  const compact = useCompact();
  const canEarlier = from - STEP_MS >= nowSlot - MIN_BACK_MS;
  const canLater = from + STEP_MS <= nowSlot + MAX_AHEAD_MS;

  // Live TV has no "All channels" (it loaded the provider's whole list): a missing category, or one of another section
  // (the category is shared with Movies and Series), opens Favorites when there are any, otherwise the first category.
  const known = storedCategoryId === 'favorites' || categories.some((c) => c.id === storedCategoryId);
  const fallbackCategoryId = favoriteChannels.length > 0 ? 'favorites' : (categories[0]?.id ?? null);
  const categoryId = known ? storedCategoryId : categoriesLoaded ? fallbackCategoryId : null;
  useEffect(() => {
    if (!known && categoriesLoaded && fallbackCategoryId) host.setCategory(fallbackCategoryId);
  }, [known, categoriesLoaded, fallbackCategoryId, host]);

  // The guide of the selected channel only: the column shows no other, and asking for 150 channels' guides made the
  // screen slow and left channels past the 150th without a guide.
  const guide = useEpgGuide(host.stores.epg, {
    categoryId: categoryId === 'favorites' ? null : categoryId,
    from,
    hours: HOURS,
    channelIds: selectedChannel ? [selectedChannel.id] : [],
  });
  const guideRef = useRef(guide);
  guideRef.current = guide;
  const nowRef = useRef(now);
  nowRef.current = now;

  const favoriteIdsKey = favoriteChannels.map((c) => c.id).join(',');

  // Load the channels of the selected category only (lazy loading); favourites by their ids.
  useEffect(() => {
    if (!categoryId) return;
    let cancelled = false;
    const catalog = host.stores.catalog.getState();
    const request =
      categoryId === 'favorites'
        ? catalog.loadLiveChannelsByIds(favoriteIdsKey ? favoriteIdsKey.split(',') : [])
        : catalog.loadLiveChannels(categoryId);
    void request.then((channels) => {
      if (cancelled || !channels) return;
      setLoadedChannels({ categoryId, channels });
      if (categoryId !== 'favorites') {
        setLearnedCounts((prev) => (prev.get(categoryId) === channels.length ? prev : new Map(prev).set(categoryId, channels.length)));
      }
      // Auto-select the first channel for the guide, but don't prime the preview until the user presses OK.
      if (channels.length > 0 && !channelSelectionInitialized.current) {
        channelSelectionInitialized.current = true;
        setSelectedChannel(channels[0]!);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [categoryId, host, favoriteIdsKey]);

  // Load categories and every category's count (one query) on mount
  useEffect(() => {
    const catalog = host.stores.catalog.getState();
    void catalog.loadCategories('live');
    void catalog.loadLiveCounts();
  }, [host]);

  const categoryCounts = useMemo(() => {
    const counts = new Map(learnedCounts);
    for (const [id, count] of Object.entries(countedCategories ?? {})) counts.set(id, count);
    return counts;
  }, [learnedCounts, countedCategories]);

  // Call useNavFocusTarget unconditionally to avoid "Rendered more hooks" error
  const navFocusTarget = host.useNavFocusTarget?.();

  const chooseCategory = (id: string | null) => {
    if (id === categoryId) return;
    host.setCategory(id);
    setSelectedProgramme(null);
    setSelectedChannel(null);
    channelSelectionInitialized.current = false;
    setPreviewPrimed(false);
  };

  // Stable, so the memoized channel rows are not all drawn again on every render (the clock ticks every 30 s).
  const playLive = useCallback(
    (channel: LiveChannel) => {
      const row = guideRef.current.rows.find((r) => r.channel.id === channel.id);
      play(host, liveTarget(channel, programmeAt(row?.programmes ?? [], nowRef.current)?.title));
    },
    [host],
  );
  const primePreview = useCallback((channel: LiveChannel) => {
    setSelectedChannel(channel);
    setPreviewPrimed(true);
  }, []);
  // TV off or the app left (D-255): back to "Press OK", so nothing streams again by itself.
  const stopPreview = useCallback(() => setPreviewPrimed(false), []);

  // Get category name for video preview overlay
  const activeCategory = categories.find((c) => c.id === categoryId);
  const categoryName = categoryId === 'favorites' ? t('Favorites') : (activeCategory?.name ?? t('Live TV'));

  // Only the list of the category on screen; null while it loads.
  const filteredChannelList = useMemo(
    () =>
      categoryId === null ? (categoriesLoaded ? [] : null) : loadedChannels?.categoryId === categoryId ? loadedChannels.channels : null,
    [categoryId, categoriesLoaded, loadedChannels],
  );

  // Channel number entry via remote number keys (0-9)
  const typedNumberRef = useRef<string>('');
  const numberTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [typedNumber, setTypedNumber] = useState<string>('');

  const clearTypedNumber = useCallback(() => {
    typedNumberRef.current = '';
    if (numberTimeoutRef.current) {
      clearTimeout(numberTimeoutRef.current);
      numberTimeoutRef.current = null;
    }
    setTypedNumber('');
  }, []);

  const commitTypedNumber = useCallback(() => {
    const num = Number(typedNumberRef.current);
    if (Number.isNaN(num) || num <= 0) {
      clearTypedNumber();
      return;
    }
    const channel = filteredChannelList?.find((c) => c.number === num);
    if (channel) {
      const row = guide.rows.find((r) => r.channel.id === channel.id);
      play(host, liveTarget(channel, programmeAt(row?.programmes ?? [], now)?.title));
      setPreviewPrimed(false);
    }
    clearTypedNumber();
  }, [filteredChannelList, guide.rows, now, host, clearTypedNumber]);

  // Handle remote navigation between columns + channel number entry
  const columnFocus = useRef<'categories' | 'channels' | 'epg'>('channels');
  useRemote(({ key, action }) => {
    if (!Platform.isTV || action !== 'down') return;

    // Channel number entry: 0-9 keys build a number, commit after 2s pause or on select
    if (/^[0-9]$/.test(key)) {
      typedNumberRef.current += key;
      setTypedNumber(typedNumberRef.current);
      if (numberTimeoutRef.current) clearTimeout(numberTimeoutRef.current);
      numberTimeoutRef.current = setTimeout(commitTypedNumber, 2000);
      return;
    }

    // Select (OK) commits the typed number immediately
    if (key === 'select' && typedNumberRef.current) {
      commitTypedNumber();
      return;
    }

    // Any other key cancels number entry
    if (typedNumberRef.current && key !== 'channelUp' && key !== 'channelDown') {
      clearTypedNumber();
    }

    if (key === 'left') {
      if (columnFocus.current === 'channels') columnFocus.current = 'categories';
      else if (columnFocus.current === 'epg') columnFocus.current = 'channels';
    } else if (key === 'right') {
      if (columnFocus.current === 'categories') columnFocus.current = 'channels';
      else if (columnFocus.current === 'channels') columnFocus.current = 'epg';
    }
    // Note: Actual focus movement would need focus refs for each column
  });

  // Cleanup timeout on unmount
  useEffect(
    () => () => {
      if (numberTimeoutRef.current) clearTimeout(numberTimeoutRef.current);
    },
    [],
  );

  const content = (
    <View style={styles.mainLayout} testID="live-main">
      {/* Left Column - Categories */}
      <View style={styles.categoriesColumnWrapper}>
        <CategoryList
          categories={categories}
          categoryId={categoryId}
          onChoose={chooseCategory}
          navUp={navFocusTarget}
          categoryCounts={categoryCounts}
          favoritesCount={favoriteChannels.length}
        />
      </View>

      {/* Middle Column - Channel List */}
      <View style={styles.channelColumnWrapper}>
        {Platform.isTV && <Text style={styles.favoriteHint}>{t('Hold OK: add to or remove from Favorites')}</Text>}
        {filteredChannelList === null ? (
          <View style={styles.loadingCenter}>
            <Loading />
          </View>
        ) : (
          <ChannelList
            channels={filteredChannelList}
            selectedChannelId={selectedChannel?.id ?? null}
            previewPrimed={previewPrimed}
            onPlayChannel={playLive}
            onPrimePreview={primePreview}
            navUp={navFocusTarget}
            inFavorites={categoryId === 'favorites'}
          />
        )}
      </View>

      {/* Right Column - Video Preview + EPG */}
      <View style={styles.videoEpgColumnWrapper}>
        <VideoAndEpg
          selectedChannel={selectedChannel}
          selectedProgramme={selectedProgramme}
          epgGuide={guide}
          now={now}
          categoryName={categoryName}
          onSelectProgramme={setSelectedProgramme}
          onPlayChannel={(target) => {
            if ('kind' in target) {
              // target is PlayTarget
              play(host, target);
            } else {
              // target is LiveChannel
              const row = guide.rows.find((r) => r.channel.id === target.id);
              play(host, liveTarget(target, programmeAt(row?.programmes ?? [], now)?.title));
            }
          }}
          _from={from}
          setFrom={setFrom}
          canEarlier={canEarlier}
          canLater={canLater}
          previewPrimed={previewPrimed}
          onPreviewStandby={stopPreview}
          typedNumber={typedNumber}
          isFavorite={favoriteChannels.some((c) => c.id === selectedChannel?.id)}
        />
      </View>
    </View>
  );

  const padding = { paddingTop: navH + spacing.md, paddingHorizontal: sizes.gutter };
  const fit = Platform.OS === 'web' ? { height: windowHeight } : null;

  return compact ? (
    <ScrollView style={[styles.screen, fit]} testID="live-screen" contentContainerStyle={[padding, { paddingBottom: 60 }]}>
      {content}
    </ScrollView>
  ) : (
    <View style={[styles.screen, fit, padding, { paddingBottom: spacing.md }]} testID="live-screen">
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  mainLayout: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: 0,
  },
  categoriesColumnWrapper: {
    width: '22%',
    minWidth: 200,
    maxWidth: 260,
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  categoriesColumn: {
    flex: 1,
    paddingVertical: spacing.xs,
  },
  categoryItem: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: spacing.xs,
    borderRadius: radius,
  },
  categoryItemActive: { backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.accent },
  categoryItemFocused: { backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.border },
  categoryItemContent: { flexDirection: 'column', gap: spacing.xs },
  categoryItemMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  favoritesIcon: { color: colors.gold, fontSize: fonts.body },
  favoriteHint: { color: colors.muted, fontSize: fonts.small, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  categoryItemLabel: { color: colors.text, fontSize: fonts.body, fontWeight: '500' },
  categoryItemLabelActive: { color: colors.strong, fontWeight: '700' },
  categoryItemCount: { color: colors.muted, fontSize: fonts.tiny },
  categoryItemCountActive: { color: colors.strong, opacity: 0.9 },

  channelColumnWrapper: {
    width: '30%',
    minWidth: 240,
    maxWidth: 320,
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  channelColumn: { flex: 1 },
  channelLine: { flexDirection: 'row' },
  channelItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  channelLineItem: { flex: 1 },
  channelItemActive: { backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.border },
  channelItemFocused: { backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.border },
  channelLogo: { width: 40, height: 40, borderRadius: 4 },
  channelLogoPlaceholder: { width: 40, height: 40, borderRadius: 4, backgroundColor: colors.raised },
  channelName: { flex: 1, color: colors.text, fontSize: fonts.body, fontWeight: '500' },
  channelNameActive: { color: colors.strong, fontWeight: '700' },
  channelNumberBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius,
    backgroundColor: colors.blue,
  },
  channelNumberText: { color: '#fff', fontSize: fonts.tiny, fontWeight: '700' },

  videoEpgColumnWrapper: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
  },
  videoEpgColumn: {
    flex: 1,
    flexDirection: 'column',
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  epgHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  guideNavButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
  },

  epgSchedule: {
    flex: 1,
    minHeight: 0,
    padding: spacing.sm,
  },
  epgEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  epgEmptyText: { color: colors.muted, fontSize: fonts.body, textAlign: 'center' },
  epgCard: {
    backgroundColor: colors.raised,
    borderRadius: radius,
    padding: spacing.sm,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  epgCardCurrent: { backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.blue },
  epgCardSelected: { borderColor: colors.blue, borderWidth: 2 },
  epgCardPast: { opacity: 0.5 },
  epgCardHeader: { flexDirection: 'column', gap: spacing.xs },
  epgCardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  liveBadge: { color: colors.blue, fontSize: fonts.tiny, fontWeight: '600' },
  catchupBadge: { color: colors.gold, fontSize: fonts.tiny, fontWeight: '600' },
  reminderBadge: { fontSize: fonts.tiny },
  epgCardTitle: { flex: 1, color: colors.text, fontSize: fonts.body, fontWeight: '600' },
  epgCardTitleCurrent: { color: colors.text },
  epgCardTimeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  epgCardTime: { color: colors.muted, fontSize: fonts.tiny },
  epgCardHint: { color: colors.blue, fontSize: fonts.tiny, marginTop: 4 },
  remindButton: { alignSelf: 'flex-start', marginTop: 4, marginBottom: 8 },
  epgCardDescription: { color: colors.muted, fontSize: fonts.tiny, marginTop: spacing.xs, lineHeight: 16 },
  epgProgressContainer: { marginTop: spacing.xs, gap: spacing.xs },
  epgProgressBar: { height: 3, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 2, overflow: 'hidden' },
  epgProgressFill: { height: '100%', backgroundColor: colors.blue, borderRadius: 2 },
  epgProgressTimes: { flexDirection: 'row', justifyContent: 'space-between' },
  epgProgressTime: { color: colors.muted, fontSize: 9 },

  loadingCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

/** Memoized for performance with many channels. */
const _VideoAndEpgMemo = memo(VideoAndEpg);
const _CategoryItemMemo = memo(CategoryItem);
const _EpgProgrammeCardMemo = memo(EpgProgrammeCard);

/** Categories that Channel +/− skip at once: a screenful, less one so the last one stays in sight. */
export function categoryPage(viewport: number, itemHeight: number): number {
  if (viewport <= 0 || itemHeight <= 0) return 5;
  return Math.max(1, Math.floor(viewport / itemHeight) - 1);
}

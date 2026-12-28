import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
// Read through the namespace: React Native Web (desktop) has no TVFocusGuideView, and a named import of it fails there.
import * as ReactNative from 'react-native';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import {
  catchupMode,
  catchupTarget,
  chunksAround,
  floorToSlot,
  formatGuideTime,
  formatProgrammeTime,
  growChunks,
  mergeSchedule,
  OVERLAY_CHUNK,
  programmeAt,
  programmeProgress,
  scheduleDay,
  scheduleWindows,
  useEpgGrids,
  useNow,
  type ChunkRange,
  type EpgGridRequest,
  type EpgListing,
  type LiveChannel,
  type PlayTarget,
  t,
  tn,
} from '@iptv/shared';
import { useScreenHost, type ScreenHost } from './host';
import { colors, fonts, radius, spacing } from './ui/theme';
import { FocusButton } from './ui/FocusButton';

/** The overlay closes after this long without a key press, focus change or scroll (D-058). */
export const GUIDE_HIDE_MS = 6000;
/** What is on now is enough for the channel list; a channel's programme has its own windows. */
const GUIDE_HOURS = 3;
/** Rows have a fixed height, so the playing channel's place is known before anything is drawn (issue #339). */
const ROW_HEIGHT = 50;
const PROGRAMME_HEIGHT = 30;
const DAY_HEIGHT = 24;
const CATEGORY_HEIGHT = 36;
/** Below this width (phones held upright) the programme takes the list's place instead of opening beside it. */
const SIDE_BY_SIDE_WIDTH = 720;

/** Desktop: no remote, so nothing to listen to. */
const noRemote: NonNullable<ScreenHost['useRemote']> = () => {};

interface GuideOverlayProps {
  channelId: string;
  categoryId: string | null;
  /** Watch a channel live (its programme on now, for the title). */
  onSelect(channel: LiveChannel, programme: EpgListing | null): void;
  /** Watch a past programme from the provider's recordings (`catchupTarget`). */
  onPlay(target: PlayTarget): void;
  onClose(): void;
  /**
   * Set by the overlay: Back (TV) or Escape (desktop) calls it first. True when it closed the programme or the
   * categories and went back to the channel list; false when the player should close the overlay.
   */
  backRef?: MutableRefObject<(() => boolean) | null>;
}

/**
 * Live TV channels over the playing channel, the same on every app (issue #237, DECISIONS.md#d-209, #d-252, #d-253).
 * A slim list of the category's channels with what is on now (a quarter of the screen); beside it, the programme of a
 * channel, where past programmes can be watched again when the channel has recordings, or the live categories, to
 * leave the category. Only about 40 channels around the playing one are drawn and have their guide loaded; more load
 * as the focus gets near the end of what is drawn. The video keeps playing underneath.
 *
 * TV: ↑/↓ move, OK on a channel plays it (with or without a guide), → opens its programme, ← the categories, OK on a
 * programme watches it, Back goes back to the list, Back again closes. Phones and desktop: a tap or click on a channel
 * plays it, its › button opens its programme, the category name above the list opens the categories. TV and phones
 * close it by themselves after GUIDE_HIDE_MS without input; Escape on the desktop goes back to the list, then closes.
 * See DECISIONS.md#d-058.
 */
export function GuideOverlay({ channelId, categoryId, onSelect, onPlay, onClose, backRef }: GuideOverlayProps) {
  const host = useScreenHost();
  const { stores, hooks } = host;
  const useRemote = host.useRemote ?? noRemote;
  const now = useNow();
  const [from] = useState(() => floorToSlot(Date.now()));
  // The category shown: the playing channel's at first, another one chosen with ← (DECISIONS.md#d-253).
  const [shownCategoryId, setShownCategoryId] = useState(categoryId);
  const categories = hooks.useCatalog((s) => s.categories.live?.data ?? []);
  const category = shownCategoryId === 'favorites' ? t('Favorites') : categories.find((c) => c.id === shownCategoryId)?.name;
  const favorites = hooks.useFavoriteChannels();
  const favoriteIds = useMemo(() => new Set(favorites.map((c) => c.id)), [favorites]);
  // Read when the category is shown, not followed: a channel removed here stays listed, so the focus is not lost and it
  // can be added back.
  const favoritesRef = useRef(favorites);
  favoritesRef.current = favorites;
  useEffect(() => {
    void stores.catalog.getState().loadCategories('live');
  }, [stores.catalog]);
  const { width } = useWindowDimensions();
  const web = Platform.OS === 'web';
  const sideBySide = width >= SIDE_BY_SIDE_WIDTH;
  const panelWidth = sideBySide ? Math.round(Math.min(400, Math.max(240, width * 0.25))) : Math.min(width, Math.max(280, width * 0.85));

  // Every channel of the category (names and logos only, usually already loaded by the Live TV page).
  const [channels, setChannels] = useState<LiveChannel[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setChannels(null);
    setFailed(false);
    const catalog = stores.catalog.getState();
    const request =
      shownCategoryId === 'favorites'
        ? catalog.loadLiveChannelsByIds(favoritesRef.current.map((c) => c.id))
        : catalog.loadLiveChannels(shownCategoryId);
    request
      .then((list) => {
        if (cancelled) return;
        if (list) setChannels(list);
        else setFailed(true);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [stores.catalog, shownCategoryId]);

  const playingIndex = useMemo(() => Math.max(0, channels?.findIndex((c) => c.id === channelId) ?? 0), [channels, channelId]);
  // The blocks of channels drawn: the ones around the playing channel, then more as the focus moves (issue #339).
  const [range, setRange] = useState<ChunkRange | null>(null);
  useEffect(() => {
    setRange(channels ? chunksAround(playingIndex, channels.length) : null);
  }, [channels, playingIndex]);
  const start = range ? range.first * OVERLAY_CHUNK : 0;
  const end = range && channels ? Math.min(channels.length, (range.last + 1) * OVERLAY_CHUNK) : 0;
  const shown = useMemo(() => channels?.slice(start, end) ?? [], [channels, start, end]);

  // One guide request per block, so a block already loaded is not asked for again when the range grows.
  const requests = useMemo<EpgGridRequest[]>(() => {
    if (!channels || !range) return [];
    const list: EpgGridRequest[] = [];
    for (let chunk = range.first; chunk <= range.last; chunk++) {
      const ids = channels.slice(chunk * OVERLAY_CHUNK, (chunk + 1) * OVERLAY_CHUNK).map((c) => c.id);
      if (ids.length) list.push({ categoryId: null, from, hours: GUIDE_HOURS, offset: 0, limit: OVERLAY_CHUNK, channelIds: ids });
    }
    return list;
  }, [channels, range, from]);
  const guide = useEpgGrids(stores.epg, requests);
  const programmesOf = useMemo(() => new Map(guide.rows.map((row) => [row.channel.id, row.programmes])), [guide.rows]);

  // Any input restarts the countdown; the overlay never closes while the user is moving through it. The desktop keeps
  // it open until it is closed: the mouse can rest on it.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const poke = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!web) timer.current = setTimeout(onClose, GUIDE_HIDE_MS);
  }, [onClose, web]);
  useEffect(() => {
    poke();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [poke]);

  // Beside the list: the programme of this channel, or the categories. `focusId` is the channel row that gets the
  // focus (TV) when the list shows; the playing channel at first, the first channel of another category.
  const [opened, setOpened] = useState<LiveChannel | null>(null);
  const [picking, setPicking] = useState(false);
  const [focusId, setFocusId] = useState(channelId);
  const focused = useRef<LiveChannel | null>(null);
  const openedRef = useRef(opened);
  openedRef.current = opened;
  const pickingRef = useRef(picking);
  pickingRef.current = picking;
  const goBack = useCallback(() => {
    const open = openedRef.current;
    if (!open && !pickingRef.current) return false;
    setOpened(null);
    setPicking(false);
    const back = open ?? focused.current;
    if (back) setFocusId(back.id);
    poke();
    return true;
  }, [poke]);
  useEffect(() => {
    if (!backRef) return;
    backRef.current = goBack;
    return () => {
      backRef.current = null;
    };
  }, [backRef, goBack]);
  const open = useCallback(
    (channel: LiveChannel) => {
      setPicking(false);
      setOpened(channel);
      poke();
    },
    [poke],
  );
  const pickCategories = useCallback(() => {
    setOpened(null);
    setPicking(true);
    poke();
  }, [poke]);
  const chooseCategory = useCallback(
    (id: string) => {
      setPicking(false);
      poke();
      if (id === shownCategoryId) {
        if (focused.current) setFocusId(focused.current.id);
        return;
      }
      setShownCategoryId(id);
      focused.current = null;
      scrolled.current = false;
      // Back in the playing channel's category, the focus goes to it; elsewhere to the first channel.
      setFocusId(id === categoryId ? channelId : '');
    },
    [poke, shownCategoryId, categoryId, channelId],
  );
  // TV: → on a channel opens its programme, ← the categories; OK plays it (onPress). Only while a channel row has the
  // focus: on a programme ← moves the focus back to the list, on a category → too.
  const focusOnChannel = useRef(false);
  useRemote(({ key, action }) => {
    if (action !== 'down' || !focusOnChannel.current || !focused.current) return;
    // Red adds the focused channel to the favorites or removes it, as on the Live TV page (D-154, issue #337).
    if (key === 'red') {
      hooks.toggleFavoriteLiveChannel(focused.current);
      poke();
    } else if (key === 'right' && openedRef.current?.id !== focused.current.id) open(focused.current);
    else if (key === 'left' && !pickingRef.current) pickCategories();
  });

  // Scroll so the playing channel is in the middle once the list is drawn (issue #339): its place is its index times
  // the row height, measured from the top of the whole category (the rows not drawn are kept as space).
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);
  const [viewHeight, setViewHeight] = useState(0);
  const scrolled = useRef(false);
  useEffect(() => {
    if (scrolled.current || !range || !viewHeight || !scrollViewRef.current) return;
    scrolled.current = true;
    const y = Math.max(0, playingIndex * ROW_HEIGHT - (viewHeight - ROW_HEIGHT) / 2);
    scrollViewRef.current.scrollTo({ y, animated: false });
  }, [range, viewHeight, playingIndex]);

  // Desktop: scrolling near the end of what is drawn draws the next block.
  const onScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      if (!channels || !range) return;
      const top = Math.floor(event.nativeEvent.contentOffset.y / ROW_HEIGHT);
      const bottom = Math.min(channels.length - 1, top + Math.ceil(viewHeight / ROW_HEIGHT));
      setRange((current) => (current ? growChunks(growChunks(current, top, channels.length), bottom, channels.length) : current));
    },
    [channels, range, viewHeight],
  );

  const { TVFocusGuideView } = ReactNative;
  const Trap = TVFocusGuideView ?? View;
  const showList = sideBySide || (!opened && !picking);
  const total = channels?.length ?? 0;
  // No preferred channel (another category): the first one drawn.
  const preferredId = focusId && channels?.some((c) => c.id === focusId) ? focusId : (shown[0]?.id ?? null);
  const categoryWidth = sideBySide ? Math.round(panelWidth * 0.8) : panelWidth;
  const listLeft = sideBySide && picking ? categoryWidth : 0;
  const panelsWidth = !sideBySide ? panelWidth : listLeft + panelWidth + (opened ? panelWidth : 0);
  return (
    <View style={[StyleSheet.absoluteFill, styles.layer]} testID="guide-overlay">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} focusable={false} accessibilityLabel={t('Close guide')} />
      <Trap
        style={[styles.panels, { width: panelsWidth }]}
        {...(web
          ? { role: 'complementary' as const, accessibilityLabel: t('Guide') }
          : { trapFocusUp: true, trapFocusDown: true, trapFocusLeft: true, trapFocusRight: true })}
      >
        {picking ? (
          <CategoryPanel
            // Favorites only when there are some: an empty list would leave the remote nothing to focus.
            categories={favorites.length && categories.length ? [{ id: 'favorites', name: t('Favorites') }, ...categories] : categories}
            current={shownCategoryId}
            playing={categoryId}
            width={categoryWidth}
            onFocus={() => {
              focusOnChannel.current = false;
              poke();
            }}
            onChoose={chooseCategory}
          />
        ) : null}
        {showList ? (
          // TV: ← from the programme comes back to the channel that was opened (autoFocus remembers it).
          <Trap
            style={[styles.panel, { width: panelWidth, left: listLeft }, (opened || picking) && styles.panelBehind]}
            {...(web ? {} : { autoFocus: true })}
          >
            <View style={styles.header}>
              <Pressable
                testID="guide-category"
                accessibilityRole="button"
                accessibilityLabel={t('Categories')}
                // TV: ← opens the categories; the name is not a stop for the D-pad.
                focusable={!Platform.isTV}
                onPress={() => (picking ? goBack() : pickCategories())}
                style={styles.categoryButton}
              >
                <Text style={styles.heading} numberOfLines={1}>
                  {Platform.isTV ? '' : '☰ '}
                  {category ?? t('All channels')}
                </Text>
              </Pressable>
              <Text style={styles.clock}>{formatGuideTime(now)}</Text>
            </View>
            {Platform.isTV && <Text style={styles.favoriteHint}>{t('Hold OK: add to or remove from Favorites')}</Text>}
            {!channels ? (
              failed ? (
                <Text style={styles.muted}>{t('The guide could not be loaded.')}</Text>
              ) : (
                <ActivityIndicator color={colors.accent} style={styles.loading} accessibilityLabel={t('Loading guide')} />
              )
            ) : total === 0 ? (
              <Text style={styles.muted}>{t('No channels in this category.')}</Text>
            ) : (
              <ScrollView
                ref={scrollViewRef}
                testID="guide-channels"
                contentContainerStyle={styles.list}
                onLayout={(event) => setViewHeight(event.nativeEvent.layout.height)}
                onScrollBeginDrag={poke}
                onScroll={web ? onScroll : undefined}
                scrollEventThrottle={100}
              >
                <View style={{ height: start * ROW_HEIGHT }} testID="guide-space-before" />
                {shown.map((channel, i) => (
                  <ChannelRow
                    key={channel.id}
                    channel={channel}
                    programmes={programmesOf.get(channel.id)}
                    now={now}
                    playing={channel.id === channelId}
                    open={opened?.id === channel.id}
                    favorite={favoriteIds.has(channel.id)}
                    onFavorite={() => {
                      hooks.toggleFavoriteLiveChannel(channel);
                      poke();
                    }}
                    preferred={!opened && !picking && channel.id === preferredId}
                    onFocus={() => {
                      focused.current = channel;
                      focusOnChannel.current = true;
                      poke();
                      // TV: ← from a programme or → from the categories close them.
                      if (Platform.isTV && (openedRef.current || pickingRef.current)) goBack();
                      setRange((current) => (current ? growChunks(current, start + i, total) : current));
                    }}
                    onPress={(programme) => onSelect(channel, programme)}
                    onOpen={() => (opened?.id === channel.id ? goBack() : open(channel))}
                  />
                ))}
                <View style={{ height: (total - end) * ROW_HEIGHT }} />
              </ScrollView>
            )}
          </Trap>
        ) : null}
        {opened ? (
          <ProgrammePanel
            key={opened.id}
            channel={opened}
            now={now}
            width={panelWidth}
            left={sideBySide ? listLeft + panelWidth : 0}
            beside={sideBySide}
            onBack={goBack}
            onFocus={() => {
              focusOnChannel.current = false;
              poke();
            }}
            onWatch={(programme) => {
              const live = Date.parse(programme.start) <= now && now < Date.parse(programme.end);
              if (live) onSelect(opened, programme);
              else if (catchupMode(opened, programme, now) === 'past') onPlay(catchupTarget(opened, programme));
            }}
            onRestart={(programme) => onPlay(catchupTarget(opened, programme))}
          />
        ) : null}
      </Trap>
    </View>
  );
}

function ChannelRow({
  channel,
  programmes,
  now,
  playing,
  open,
  favorite,
  onFavorite,
  preferred,
  onFocus,
  onPress,
  onOpen,
}: {
  channel: LiveChannel;
  /** Undefined while its guide loads. */
  programmes: EpgListing[] | undefined;
  now: number;
  playing: boolean;
  open: boolean;
  favorite: boolean;
  /** Adds it to the favorites or removes it: the ♥ button on phones and the desktop (TV: hold OK, or the Red key). */
  onFavorite(): void;
  /** Has the focus when the list shows (the playing channel, or the one whose programme was open). */
  preferred: boolean;
  onFocus(): void;
  /** Plays the channel, with what is on now for the title (null without a guide). */
  onPress(programme: EpgListing | null): void;
  /** Opens (or closes) its programme: → on TV, the › button on phones and the desktop. */
  onOpen(): void;
}) {
  const [focused, setFocused] = useState(false);
  const self = useRef<ReactNative.ViewInstance>(null);
  // Desktop: the preferred row has the focus first, so the keyboard starts there (TV: hasTVPreferredFocus).
  useEffect(() => {
    if (preferred && Platform.OS === 'web') (self.current as unknown as HTMLElement | null)?.focus?.({ preventScroll: true } as never);
  }, [preferred]);
  const onNow = programmes ? programmeAt(programmes, now) : null;
  return (
    <Pressable
      ref={self}
      testID={`guide-channel-${channel.id}`}
      accessibilityRole="button"
      accessibilityLabel={[
        channel.name,
        onNow ? t('now: {title}', { title: onNow.title }) : null,
        playing ? t('playing') : null,
        favorite ? t('favorite') : null,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ selected: playing, expanded: open }}
      hasTVPreferredFocus={Platform.OS === 'web' ? undefined : preferred}
      onFocus={() => {
        setFocused(true);
        onFocus();
      }}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setFocused(true)}
      onHoverOut={() => setFocused(false)}
      onPress={() => onPress(onNow)}
      // TV remotes without colour keys (Chromecast): OK held, DECISIONS.md#d-268. Phone and desktop have the ♥ button.
      onLongPress={Platform.isTV ? onFavorite : undefined}
      style={[
        styles.row,
        Platform.OS === 'web' && webNoOutline,
        playing && styles.rowPlaying,
        open && styles.rowOpen,
        focused && styles.rowFocused,
      ]}
    >
      <Text style={styles.number} numberOfLines={1}>
        {channel.number ?? ''}
      </Text>
      <View style={styles.logo}>
        {channel.logoUrl ? (
          <Image source={{ uri: channel.logoUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" />
        ) : (
          <Text style={styles.initial}>{channel.name.charAt(0)}</Text>
        )}
      </View>
      <View style={styles.info}>
        <Text style={styles.channel} numberOfLines={1}>
          {channel.name}
          {playing ? <Text style={styles.playing}> ●</Text> : null}
        </Text>
        {onNow ? (
          <>
            <Text style={styles.now} numberOfLines={1}>
              {onNow.title}
            </Text>
            <View style={styles.track}>
              <View style={[styles.value, { width: `${Math.round(programmeProgress(onNow, now) * 100)}%` }]} />
            </View>
          </>
        ) : (
          <Text style={styles.next} numberOfLines={1}>
            {programmes ? t('No guide information') : ' '}
          </Text>
        )}
      </View>
      {Platform.isTV ? (
        favorite ? (
          <Text style={styles.favoriteMark}>♥</Text>
        ) : null
      ) : (
        <Pressable
          testID={`guide-favorite-${channel.id}`}
          accessibilityRole="button"
          accessibilityLabel={
            favorite ? t('Remove {name} from favorites', { name: channel.name }) : t('Add {name} to favorites', { name: channel.name })
          }
          onPress={onFavorite}
          hitSlop={4}
          style={styles.openButton}
        >
          <Text style={[styles.favoriteButtonText, favorite && styles.favoriteMark]}>{favorite ? '♥' : '♡'}</Text>
        </Pressable>
      )}
      <Pressable
        testID={`guide-open-${channel.id}`}
        accessibilityRole="button"
        accessibilityLabel={t('Programme of {name}', { name: channel.name })}
        // TV: → opens it; the D-pad stays on the rows.
        focusable={!Platform.isTV}
        onPress={onOpen}
        hitSlop={8}
        style={styles.openButton}
      >
        <Text style={[styles.openText, open && styles.openTextOn]}>›</Text>
      </Pressable>
    </Pressable>
  );
}

/** The live categories, to show another one's channels (DECISIONS.md#d-253). */
function CategoryPanel({
  categories,
  current,
  playing,
  width,
  onFocus,
  onChoose,
}: {
  categories: readonly { id: string; name: string }[];
  /** The category shown in the list. */
  current: string | null;
  /** The playing channel's category. */
  playing: string | null;
  width: number;
  onFocus(): void;
  onChoose(id: string): void;
}) {
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);
  const [viewHeight, setViewHeight] = useState(0);
  const index = categories.findIndex((c) => c.id === current);
  useEffect(() => {
    if (!viewHeight || index < 0) return;
    scrollViewRef.current?.scrollTo({ y: Math.max(0, index * CATEGORY_HEIGHT - (viewHeight - CATEGORY_HEIGHT) / 2), animated: false });
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewHeight]);
  return (
    <View style={[styles.panel, styles.categoryPanel, { width }]} testID="guide-categories">
      <View style={styles.header}>
        <Text style={styles.heading} numberOfLines={1}>
          {t('Categories')}
        </Text>
      </View>
      {categories.length === 0 ? (
        <ActivityIndicator color={colors.accent} style={styles.loading} accessibilityLabel={t('Loading guide')} />
      ) : (
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.list}
          onLayout={(event) => setViewHeight(event.nativeEvent.layout.height)}
          onScrollBeginDrag={onFocus}
        >
          {categories.map((category) => (
            <CategoryRow
              key={category.id}
              name={category.name}
              id={category.id}
              current={category.id === current}
              playing={category.id === playing}
              onFocus={onFocus}
              onPress={() => onChoose(category.id)}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function CategoryRow({
  id,
  name,
  current,
  playing,
  onFocus,
  onPress,
}: {
  id: string;
  name: string;
  current: boolean;
  playing: boolean;
  onFocus(): void;
  onPress(): void;
}) {
  const [focused, setFocused] = useState(false);
  const self = useRef<ReactNative.ViewInstance>(null);
  useEffect(() => {
    if (current && Platform.OS === 'web') (self.current as unknown as HTMLElement | null)?.focus?.({ preventScroll: true } as never);
    // Only when the categories open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Pressable
      ref={self}
      testID={`guide-category-${id}`}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected: current }}
      hasTVPreferredFocus={Platform.OS === 'web' ? undefined : current}
      onFocus={() => {
        setFocused(true);
        onFocus();
      }}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setFocused(true)}
      onHoverOut={() => setFocused(false)}
      onPress={onPress}
      style={[styles.category, Platform.OS === 'web' && webNoOutline, current && styles.rowOpen, focused && styles.rowFocused]}
    >
      <Text style={styles.categoryName} numberOfLines={1}>
        {name}
      </Text>
      {playing ? <Text style={styles.playing}>●</Text> : null}
    </Pressable>
  );
}

type ScheduleItem = { kind: 'day'; label: string; key: string } | { kind: 'programme'; programme: EpgListing; key: string };

/** Level 2: one channel's programme, a day back when it has recordings (issue #226) and about a day ahead. */
function ProgrammePanel({
  channel,
  now,
  width,
  left,
  beside,
  onBack,
  onFocus,
  onWatch,
  onRestart,
}: {
  channel: LiveChannel;
  now: number;
  width: number;
  left: number;
  /** Beside the channel list (false: in its place, on phones). */
  beside: boolean;
  onBack(): void;
  onFocus(): void;
  onWatch(programme: EpgListing): void;
  onRestart(programme: EpgListing): void;
}) {
  const { stores } = useScreenHost();
  const [openedAt] = useState(() => Date.now());
  const requests = useMemo<EpgGridRequest[]>(
    () =>
      scheduleWindows(openedAt, !!channel.hasCatchup).map((window) => ({
        categoryId: null,
        from: window.from,
        hours: window.hours,
        offset: 0,
        limit: 1,
        channelIds: [channel.id],
      })),
    [openedAt, channel],
  );
  const guide = useEpgGrids(stores.epg, requests);
  const programmes = useMemo(() => mergeSchedule(guide.rows.map((row) => row.programmes)), [guide.rows]);
  const items = useMemo(() => {
    const list: ScheduleItem[] = [];
    let day = '';
    for (const programme of programmes) {
      const label = scheduleDay(Date.parse(programme.start), now);
      if (label !== day) list.push({ kind: 'day', label, key: `day-${programme.start}` });
      day = label;
      list.push({ kind: 'programme', programme, key: programme.start });
    }
    return list;
  }, [programmes, now]);
  const current = programmeAt(programmes, now);
  const [selected, setSelected] = useState<EpgListing | null>(null);
  const shownDetail = selected ?? current;

  // Open at what is on now: its place is the sum of the fixed heights above it.
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);
  const [viewHeight, setViewHeight] = useState(0);
  const scrolled = useRef(false);
  useEffect(() => {
    // Once every day is in: an earlier one arriving later would push what is on now out of view.
    if (scrolled.current || guide.loading || !current || !viewHeight || !scrollViewRef.current) return;
    let y = 0;
    for (const item of items) {
      if (item.kind === 'programme' && item.programme.start === current.start) break;
      y += item.kind === 'day' ? DAY_HEIGHT : PROGRAMME_HEIGHT;
    }
    scrolled.current = true;
    scrollViewRef.current.scrollTo({ y: Math.max(0, y - (viewHeight - PROGRAMME_HEIGHT) / 2), animated: false });
  }, [items, current, viewHeight, guide.loading]);

  const replayDays = channel.catchupDays ?? 0;
  return (
    <View style={[styles.panel, styles.programmePanel, { width, left }]} testID="guide-programme">
      <View style={styles.channelHeader}>
        {!beside ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={onBack} style={styles.back}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
        ) : null}
        <View style={styles.logo}>
          {channel.logoUrl ? (
            <Image source={{ uri: channel.logoUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          ) : (
            <Text style={styles.initial}>{channel.name.charAt(0)}</Text>
          )}
        </View>
        <View style={styles.info}>
          <Text style={styles.channel} numberOfLines={1}>
            {channel.number ? `${channel.number} · ` : ''}
            {channel.name}
          </Text>
          <Text style={styles.next} numberOfLines={1}>
            {!channel.hasCatchup
              ? t('No replay on this channel')
              : replayDays > 0
                ? tn('Replay up to {count} day back', 'Replay up to {count} days back', replayDays)
                : t('Replay of past programmes')}
          </Text>
        </View>
      </View>
      {programmes.length === 0 ? (
        guide.loading ? (
          <ActivityIndicator color={colors.accent} style={styles.loading} accessibilityLabel={t('Loading guide')} />
        ) : (
          <Text style={styles.muted}>{guide.error ? t('The guide could not be loaded.') : t('No guide information')}</Text>
        )
      ) : (
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.list}
          onLayout={(event) => setViewHeight(event.nativeEvent.layout.height)}
          onScrollBeginDrag={onFocus}
        >
          {items.map((item) =>
            item.kind === 'day' ? (
              <Text key={item.key} style={styles.day} numberOfLines={1}>
                {item.label}
              </Text>
            ) : (
              <ProgrammeRow
                key={item.key}
                channel={channel}
                programme={item.programme}
                now={now}
                preferred={item.programme.start === current?.start}
                onFocus={() => {
                  setSelected(item.programme);
                  onFocus();
                }}
                onPress={() => onWatch(item.programme)}
                onRestart={() => onRestart(item.programme)}
              />
            ),
          )}
        </ScrollView>
      )}
      {shownDetail ? <ProgrammeDetail channel={channel} programme={shownDetail} now={now} /> : null}
    </View>
  );
}

function ProgrammeRow({
  channel,
  programme,
  now,
  preferred,
  onFocus,
  onPress,
  onRestart,
}: {
  channel: LiveChannel;
  programme: EpgListing;
  now: number;
  preferred: boolean;
  onFocus(): void;
  onPress(): void;
  /** Plays the programme on now from its start (issue #413): hold OK on the TV, the button under it elsewhere. */
  onRestart(): void;
}) {
  const [focused, setFocused] = useState(false);
  const start = Date.parse(programme.start);
  const end = Date.parse(programme.end);
  const live = start <= now && now < end;
  const replay = catchupMode(channel, programme, now) === 'past';
  const past = end <= now;
  const watchable = live || replay;
  const restartable = catchupMode(channel, programme, now) === 'restart';
  const row = (
    <Pressable
      testID={`guide-programme-${programme.start}`}
      accessibilityRole={watchable ? 'button' : 'text'}
      accessibilityLabel={[programme.title, formatProgrammeTime(programme), live ? t('Live') : null, replay ? t('Replay') : null]
        .filter(Boolean)
        .join(', ')}
      hasTVPreferredFocus={Platform.OS === 'web' ? undefined : preferred}
      onFocus={() => {
        setFocused(true);
        onFocus();
      }}
      onBlur={() => setFocused(false)}
      onHoverIn={() => {
        setFocused(true);
        onFocus();
      }}
      onHoverOut={() => setFocused(false)}
      onPress={watchable ? onPress : undefined}
      onLongPress={Platform.isTV && restartable ? onRestart : undefined}
      style={[styles.programme, Platform.OS === 'web' && webNoOutline, live && styles.programmeLive, focused && styles.rowFocused]}
    >
      <Text style={[styles.time, !live && !replay && styles.dim]}>{formatGuideTime(start)}</Text>
      <Text style={[styles.title, past && !replay && styles.dim, !past && !live && styles.later]} numberOfLines={1}>
        {programme.title}
      </Text>
      {live ? <Text style={[styles.tag, styles.tagLive]}>{t('LIVE')}</Text> : null}
      {replay ? <Text style={[styles.tag, styles.tagReplay]}>↺ {t('Replay')}</Text> : null}
    </Pressable>
  );
  if (Platform.isTV || !restartable) return row;
  return (
    <View>
      {row}
      <FocusButton testID="guide-restart" label={t('From the start')} variant="secondary" style={styles.restart} onPress={onRestart} />
    </View>
  );
}

/** The focused programme: its time, description and what OK does. */
function ProgrammeDetail({ channel, programme, now }: { channel: LiveChannel; programme: EpgListing; now: number }) {
  const start = Date.parse(programme.start);
  const live = start <= now && now < Date.parse(programme.end);
  const replay = catchupMode(channel, programme, now) === 'past';
  return (
    <View style={styles.detail} testID="guide-programme-detail">
      <Text style={styles.channel} numberOfLines={1}>
        {programme.title}
      </Text>
      <Text style={styles.next} numberOfLines={1}>
        {formatProgrammeTime(programme)}
      </Text>
      {programme.description ? (
        <Text style={styles.description} numberOfLines={3}>
          {programme.description}
        </Text>
      ) : null}
      {live || replay ? <Text style={styles.action}>▶ {live ? t('Watch live') : t('Watch again')}</Text> : null}
      {Platform.isTV && catchupMode(channel, programme, now) === 'restart' ? (
        <Text style={styles.next}>{t('Hold OK to watch from the start')}</Text>
      ) : null}
    </View>
  );
}

/** Desktop: the row lights up when focused, in place of the browser's ring. */
const webNoOutline = { outlineStyle: 'none' } as unknown as ViewStyle;

const styles = StyleSheet.create({
  // Over the desktop player's controls.
  layer: { zIndex: 5 },
  panels: { position: 'absolute', top: 0, left: 0, bottom: 0, flexDirection: 'row' },
  // See-through so the channel stays visible behind the list.
  panel: { position: 'absolute', top: 0, left: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.72)', paddingTop: spacing.lg },
  panelBehind: { backgroundColor: 'rgba(0,0,0,0.8)' },
  categoryPanel: { borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.12)' },
  categoryButton: { flexShrink: 1 },
  category: {
    height: CATEGORY_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius,
  },
  categoryName: { flex: 1, color: colors.text, fontSize: fonts.small },
  openButton: { width: 22, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  openText: { color: colors.muted, fontSize: fonts.heading },
  openTextOn: { color: colors.accent },
  favoriteHint: { color: colors.muted, fontSize: fonts.small, paddingHorizontal: spacing.sm, paddingBottom: 4 },
  favoriteButtonText: { color: colors.muted, fontSize: fonts.body },
  favoriteMark: { color: colors.gold, fontSize: fonts.body },
  programmePanel: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.12)', paddingBottom: spacing.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  heading: { color: colors.strong, fontSize: fonts.body, fontWeight: '700', flexShrink: 1 },
  clock: { color: colors.muted, fontSize: fonts.small, fontVariant: ['tabular-nums'] },
  loading: { marginTop: spacing.xl },
  list: { paddingHorizontal: spacing.xs, paddingBottom: spacing.xl },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius,
  },
  rowPlaying: { backgroundColor: 'rgba(255,255,255,0.08)' },
  rowOpen: { backgroundColor: 'rgba(255,255,255,0.14)', borderLeftWidth: 3, borderLeftColor: colors.accent },
  rowFocused: { backgroundColor: 'rgba(255,255,255,0.24)' },
  number: { color: colors.muted, fontSize: fonts.tiny, width: 22, textAlign: 'right', fontVariant: ['tabular-nums'] },
  logo: { width: 44, height: 30, alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.muted, fontSize: fonts.body, fontWeight: '700' },
  info: { flex: 1, gap: 1, minWidth: 0 },
  channel: { color: colors.strong, fontSize: fonts.small, fontWeight: '700' },
  playing: { color: colors.accent, fontWeight: '700' },
  now: { color: colors.text, fontSize: fonts.tiny },
  next: { color: colors.muted, fontSize: fonts.tiny },
  muted: { color: colors.muted, fontSize: fonts.small, paddingHorizontal: spacing.lg },
  track: { height: 2, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 2 },
  value: { height: 2, backgroundColor: colors.accent },
  channelHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, marginBottom: spacing.sm },
  back: { paddingHorizontal: spacing.xs },
  backText: { color: colors.strong, fontSize: fonts.heading },
  day: {
    height: DAY_HEIGHT,
    lineHeight: DAY_HEIGHT,
    color: colors.muted,
    fontSize: fonts.tiny,
    fontWeight: '700',
    textTransform: 'uppercase',
    paddingHorizontal: spacing.sm,
  },
  programme: {
    height: PROGRAMME_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius,
  },
  restart: { alignSelf: 'flex-start', marginTop: 4, marginBottom: 8 },
  programmeLive: { backgroundColor: 'rgba(229,9,20,0.18)' },
  time: { color: colors.muted, fontSize: fonts.tiny, width: 36, fontVariant: ['tabular-nums'] },
  title: { flex: 1, color: colors.text, fontSize: fonts.small },
  later: { color: colors.muted },
  dim: { color: '#777' },
  tag: { fontSize: 9, fontWeight: '700', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, overflow: 'hidden' },
  tagLive: { backgroundColor: colors.accent, color: colors.strong },
  tagReplay: { backgroundColor: colors.gold, color: '#000' },
  detail: {
    marginHorizontal: spacing.sm,
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius,
    backgroundColor: 'rgba(255,255,255,0.07)',
    gap: 2,
  },
  description: { color: colors.text, fontSize: fonts.tiny, lineHeight: 14 },
  action: { color: colors.strong, fontSize: fonts.tiny, fontWeight: '700', marginTop: spacing.xs },
});

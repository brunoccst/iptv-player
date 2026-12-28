import { useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  t,
  titleMenuItems,
  useWatchedToggle,
  type LibrarySection,
  type MasterDetails,
  type PlayTarget,
  type TitleActionId,
  type VariantInfo,
} from '@iptv/shared';
import { useScreenHost, type TitleDownload } from './host';
import { DownloadButton } from './ui/DownloadButton';
import { FocusButton } from './ui/FocusButton';
import { FocusRow } from './ui/FocusRow';
import { IconButton } from './ui/IconButton';
import { OptionList } from './ui/OptionList';
import { ProgressRing } from './ui/ProgressRing';
import { RegroupButton, useRegroupMenu } from './ui/RegroupButton';
import { TrailerButton } from './ui/TrailerButton';
import { TrailerPlayer } from './ui/TrailerPlayer';
import { colors, fonts } from './ui/theme';
import { WatchedButton } from './ui/WatchedButton';
import { WatchlistButton } from './ui/WatchlistButton';

const GAP = 12;
const ICON = 40;
/** Room a Trailer button takes. Assumed for every title, so the buttons do not change from one title to the next. */
const TRAILER = 124;
/** A button's width before it is drawn: padding, icon and about 8 dp a letter. */
const buttonWidth = (label: string) => 72 + 8 * label.length;
/** Narrower than this and upright: a phone, which always has the menu. */
const PHONE_WIDTH = 600;

export interface TitleActionsProps {
  section: LibrarySection;
  master: MasterDetails;
  variant: VariantInfo;
  playLabel: string;
  playDisabled?: boolean;
  onPlay(): void;
  trailerId: string | null | undefined;
  /** What Play on the paired TV starts there. */
  tvTarget: PlayTarget | null;
  watchedKind: 'movie' | 'series';
  watched: boolean;
  onWatched(watched: boolean): Promise<void>;
  /** Movies only: the download and the other player, where this app has them. */
  movie?: {
    target: PlayTarget;
    durationSeconds: number | null | undefined;
    download: TitleDownload | null;
    external: { kind: 'app' | 'vlc'; label: string; open(): void } | null;
  };
  /** Two columns (D-158): the width of the left one, and whether episodes are beside it. */
  split: { width: number; episodes: boolean } | null;
}

/**
 * The details' buttons, always one line (DECISIONS.md#d-279): Play/Resume, Trailer where there is one, then the round
 * buttons; where those would not all fit, "…" with the same options in a list. Where Play's text is too long for
 * Trailer to stay beside it, Trailer is the list's first line.
 */
export function TitleActions(props: TitleActionsProps) {
  const { section, master, variant, playLabel, trailerId, watched, watchedKind, movie, split } = props;
  const host = useScreenHost();
  const playOnTv = (host.details.usePlayOnTv ?? noTv)(props.tvTarget);
  const myList = host.hooks.useWatchlistToggle(section, master);
  const watchedToggle = useWatchedToggle(watchedKind, watched, props.onWatched);
  const regroup = useRegroupMenu(section, master, variant);
  const [menu, setMenu] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const { width: windowWidth, height } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const [playWidth, setPlayWidth] = useState<number | null>(null);

  const download = movie?.download ?? null;
  const external = movie?.external ?? null;
  const panel = Math.min(850, windowWidth - 32);
  const room = measured ?? (split ? split.width - 72 : panel - (windowWidth <= 720 ? 32 : 64));
  const playRoom = playWidth ?? buttonWidth(playLabel);
  const icons = [download, playOnTv, external, true, true, regroup.available].filter(Boolean).length;
  const phone = !Platform.isTV && Platform.OS !== 'web' && height >= windowWidth && windowWidth < PHONE_WIDTH;
  const compactRow = phone || playRoom + GAP + TRAILER + icons * (ICON + GAP) > room;
  const trailerInMenu = compactRow && !!trailerId && playRoom + GAP + TRAILER + GAP + ICON > room;
  // Upright: Play and Trailer share the line.
  const fill = compactRow && !split;

  const run: Record<TitleActionId, () => void> = {
    trailer: () => setTrailerOpen(true),
    mylist: myList.toggle,
    watched: watchedToggle.toggle,
    unwatched: watchedToggle.toggle,
    download: () => download?.toggle(),
    'play-on-tv': () => playOnTv?.play(),
    external: () => external?.open(),
    regroup: regroup.open,
  };
  const items = titleMenuItems({
    trailer: trailerInMenu,
    myList: { saved: myList.saved, label: myList.hint },
    watched: { watched, label: watchedToggle.label },
    download: download?.menu,
    tvName: playOnTv?.tvName,
    externalPlayer: external?.kind ?? null,
    regroup: regroup.available && !regroup.busy,
  });
  const downloading = download && ['queued', 'downloading', 'paused'].includes(download.status);

  return (
    <View style={styles.block} onLayout={(event) => setMeasured(event.nativeEvent.layout.width || null)}>
      <FocusRow style={styles.row} rightOpen={!!split?.episodes} testID="details-actions">
        <View style={fill && styles.fill} onLayout={fill ? undefined : (event) => setPlayWidth(event.nativeEvent.layout.width || null)}>
          <FocusButton
            label={playLabel}
            icon="play"
            variant="primary"
            hasTVPreferredFocus
            disabled={props.playDisabled}
            testID="details-play"
            onPress={props.onPlay}
          />
        </View>
        {trailerInMenu ? null : <TrailerButton youtubeId={trailerId} title={master.title} style={fill && styles.fill} />}
        {compactRow ? (
          <View>
            <IconButton icon="more" label={t('More options')} testID="details-more" onPress={() => setMenu(true)} />
            {/* The title downloads: how far, around "…". */}
            {downloading ? (
              <View style={styles.ring} pointerEvents="none" testID="details-more-progress">
                <ProgressRing value={download.progress} size={ICON} />
              </View>
            ) : null}
            <PageTitle section={section} master={master} />
          </View>
        ) : (
          <View style={styles.icons} testID="details-icon-actions">
            {movie ? <DownloadButton target={movie.target} durationSeconds={movie.durationSeconds} /> : null}
            {playOnTv ? <IconButton icon="tv" label={playOnTv.label} testID="details-play-on-tv" onPress={playOnTv.play} /> : null}
            {external ? <IconButton icon="external" label={external.label} testID="details-external" onPress={external.open} /> : null}
            <WatchedButton kind={watchedKind} watched={watched} onChange={props.onWatched} />
            <WatchlistButton section={section} title={master} />
            <RegroupButton section={section} master={master} variant={variant} />
          </View>
        )}
      </FocusRow>
      {compactRow && regroup.busy ? <Text style={styles.note}>{t('Loading')}</Text> : null}
      {compactRow && regroup.error ? (
        <Text style={styles.error} role="alert">
          {regroup.error}
        </Text>
      ) : null}
      <OptionList
        visible={menu && compactRow}
        title={master.title}
        options={items}
        onPick={(id) => run[id as TitleActionId]()}
        onClose={() => setMenu(false)}
        testID="details-menu"
      />
      {compactRow ? regroup.dialogs : null}
      {trailerOpen && trailerId ? <TrailerPlayer youtubeId={trailerId} title={master.title} onClose={() => setTrailerOpen(false)} /> : null}
    </View>
  );
}

const noTv = () => null;

/** TV: the remote's Red key adds this title to My List (D-154), also while the menu stands in for the My List button. */
function PageTitle({ section, master }: { section: LibrarySection; master: MasterDetails }) {
  useScreenHost().details.usePageTitle?.(section, master);
  return null;
}

const styles = StyleSheet.create({
  block: { alignSelf: 'stretch', gap: 8 },
  row: { flexDirection: 'row', gap: GAP, alignItems: 'center' },
  fill: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  icons: { flexDirection: 'row', gap: GAP, alignItems: 'center' },
  ring: { position: 'absolute', top: 0, left: 0 },
  note: { color: colors.muted, fontSize: fonts.small },
  error: { color: colors.accent, fontSize: fonts.small },
});

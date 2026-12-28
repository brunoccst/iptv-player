import { useEffect, useMemo } from 'react';
import { Platform } from 'react-native';
import { BackupDialog, setScreenHost, type DownloadEntry, type ScreenHost, type TvPlayerViewComponent } from '@iptv/screens';
import { TrailerView, TvPlayerView } from '../modules/tv-media';
import { currentRoute } from './navigation/navStore';

const NO_NOTES: string[] = [];
import { api, appContext, downloadsStore, navStore, stores } from './appContext';
import { t, type UiLanguage } from '@iptv/shared';
import { appConfig, providerUserAgent } from './config';
import { backupFiles } from './backupFiles';
import { about } from './about';
import { confirmCloseApp, confirmSignOut } from './signOut';
import { PlaybackSettings } from './components/PlaybackSettings';
import { TvMedia } from '../modules/tv-media';
import { CenteringScrollView } from './components/CenterScroll';
import {
  continueMenuItems,
  useContinueWatching,
  useCatalog,
  useChannelSearch,
  useDownloads,
  useHeroTitle,
  useHiddenCategories,
  useKidsCategories,
  useLanguageSettings,
  useLibrary,
  useLiveHomeRow,
  useMergeCandidates,
  useNav,
  useOfflineAccess,
  usePagedLibrary,
  usePin,
  useProgrammeSearch,
  useProfileEditor,
  useProfilePicker,
  useMovieDetails,
  useProgrammeDescription,
  useProgress,
  useQualityUpgrades,
  useNewSeasons,
  useRegroup,
  useDueReminder,
  useReminders,
  useSeriesDetails,
  useSession,
  useTitleCard,
  useWatchlist,
  useWatchlistToggle,
  useFavoriteChannels,
  toggleFavoriteLiveChannel,
  useRecentChannels,
} from './hooks';
import { colors, useNavHeight } from './theme';
import { canScanQr, usePairingServer } from './pairing/pairing';
import { openPairingDialog, PairingCode } from './pairing/PairingDialogs';
import { blurTitle, focusTitle, focusLiveChannel, blurLiveChannel, useColourPageTitle } from './tv/colourKeys';
import { useDownload } from './downloads/useDownload';
import { useExternalPlayer } from './player/useExternalPlayer';
import { usePlayOnTv } from './pairing/usePlayOnTv';
import { useRemote } from './tv/remote';
import { HeldKeyView } from '../modules/tv-media';
import { useNavFocusTarget } from '@iptv/screens';

/**
 * The TV and phone side of the screens shared with the desktop app (issue #237, DECISIONS.md#d-193): a page that keeps
 * the focused row in view, details as a panel over it, hold OK (a long touch) for a title's menu (D-078) and the
 * remote's colour keys (D-154). Imported by the modules that render shared screens, so it is set before they draw.
 */
const host: ScreenHost = {
  hooks: {
    useTitleCard,
    useWatchlist,
    usePagedLibrary,
    useCatalog,
    useLibrary,
    useProgress,
    useChannelSearch,
    useProgrammeSearch,
    useHeroTitle,
    useLiveHomeRow,
    continueMenuItems,
    useContinueWatching,
    useOfflineAccess,
    useSession,
    useProfilePicker,
    useProfileEditor,
    useDueReminder,
    useReminders,
    useProgrammeDescription,
    useMovieDetails,
    useSeriesDetails,
    useWatchlistToggle,
    useRegroup,
    useMergeCandidates,
    useQualityUpgrades,
    useNewSeasons,
    useKidsCategories,
    useHiddenCategories,
    useLanguageSettings,
    usePin,
    useFavoriteChannels,
    toggleFavoriteLiveChannel,
    useRecentChannels,
  },
  api,
  subtitles: appContext.subtitles,
  stores,
  providerUserAgent,
  openDetails: (section, masterId) => navStore.getState().push({ name: 'details', section, masterId }),
  play: (target) => navStore.getState().push({ name: 'player', target }),
  openSection: (section, categoryId = null) =>
    section === 'mylist' ? navStore.getState().goSection('mylist') : navStore.getState().openCategory(section, categoryId),
  setScrolled: (scrolled) => navStore.getState().setScrolled(scrolled),
  signIn: {
    appName: appConfig.appName,
    note: () => t('The app talks to your IPTV provider directly. Your password stays on this device, stored encrypted.'),
    chooseLanguage: (language) => void appContext.uiLanguage.choose(language as UiLanguage),
    Restore: ({ onClose }) => <BackupDialog mode="restore" onClose={onClose} />,
    DeviceCode: function DeviceCode() {
      return <PairingCode state={usePairingServer()} size={170} />;
    },
    scan: { available: canScanQr, open: () => openPairingDialog('scan') },
  },
  about,
  backup: backupFiles,
  account: {
    backup: { label: () => t('Back up data'), Dialog: ({ onClose }) => <BackupDialog mode="backup" onClose={onClose} /> },
    sync: { icon: Platform.isTV ? 'phone' : 'tv', run: () => openPairingDialog() },
    // Read when the menu draws: only builds with the FFmpeg audio decoders have something to choose (D-059).
    get playback() {
      return TvMedia.ffmpegAudioAvailable() ? { Dialog: PlaybackSettings } : null;
    },
    log: { run: () => navStore.getState().goSection('log') },
    closeApp: confirmCloseApp,
    goHome: () => navStore.getState().goSection('home'),
  },
  profiles: { signOut: confirmSignOut },
  useDownloads: function useTvDownloads() {
    const records = useDownloads((s) => s.records);
    useEffect(() => downloadsStore.getState().refresh(), []);
    const entries = useMemo(
      () =>
        Object.values(records)
          .filter((record) => record.state !== 'removing')
          .map((record): DownloadEntry => ({
            id: record.id,
            title: record.target.title,
            subtitle: record.target.subtitle,
            posterUrl: record.target.posterUrl,
            state: record.state === 'removing' ? 'unknown' : record.state,
            progress: record.progress,
            bytesDownloaded: record.bytesDownloaded,
            play: () => navStore.getState().push({ name: 'player', target: record.target }),
            pause: () => downloadsStore.getState().pause(record.id),
            resume: () => downloadsStore.getState().resume(record.id),
            remove: () => downloadsStore.getState().remove(record.id),
          })),
      [records],
    );
    return { entries, notes: NO_NOTES };
  },
  useSearch: () => ({ text: useNav((s) => s.search), submits: useNav((s) => s.searchSubmits) }),
  useCategory: () => useNav((s) => s.categoryId),
  setCategory: (categoryId) => navStore.getState().setCategory(categoryId),
  openedFromNav: () => navStore.getState().openedFromNav,
  useRemote,
  heldKeyView: HeldKeyView,
  trailer: {
    View: TrailerView,
    // Phones play it on Wi-Fi only (DECISIONS.md#d-277).
    allowed: () => Platform.isTV || !TvMedia.isNetworkMetered(),
    useCovered: () => useNav((s) => currentRoute(s).name !== 'section' || s.menuOpen),
  },
  useNavFocusTarget,
  Page: function Page({ children, testID }) {
    const navH = useNavHeight();
    return (
      <CenteringScrollView
        onlyCentering
        style={{ flex: 1, backgroundColor: colors.bg }}
        testID={testID}
        contentContainerStyle={{ paddingTop: navH + 24, paddingBottom: 60 }}
      >
        {children}
      </CenteringScrollView>
    );
  },
  MenuTrigger: ({ children, onOpen }) => children(onOpen),
  details: {
    close: () => navStore.getState().back(),
    useRevision: () => useNav((s) => s.libraryRevision),
    useDownload,
    usePlayOnTv,
    useExternalPlayer,
    replace: (section, masterId) => navStore.getState().replaceTop({ name: 'details', section, masterId }),
    usePageTitle: (section, card) => useColourPageTitle({ section, card }),
  },
  focusTitle: (section, card) => focusTitle({ section, card }),
  blurTitle,
  focusLiveChannel: (channel) => focusLiveChannel({ channel }),
  blurLiveChannel,
  // TV native player view (react-native-tvos); provided by the TV app's TvMedia module.
  get tvPlayerView(): TvPlayerViewComponent {
    return TvPlayerView;
  },
};

setScreenHost(host);

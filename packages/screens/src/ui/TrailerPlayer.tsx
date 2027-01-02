import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { t } from '@iptv/shared';
import { useScreenHost } from '../host';
import { IconButton } from './IconButton';
import { colors, fonts } from './theme';
import { trailerPage } from './trailerPage';
import { useForeground } from './useForeground';
import { useTrailerStatus } from './useTrailerStatus';

const CLOSE_SIZE = 40;
const GAP = 8;

/**
 * Phones and tablets: where the 16:9 video and the close button go on a screen of this size, the status bar or camera
 * being `inset` high. The button sits beside the video where the strip there is wide enough, else above it, with the
 * video made smaller if need be: never over it (DECISIONS.md#d-278).
 */
export function trailerLayout(width: number, height: number, inset: number) {
  const fit = (maxHeight: number) => {
    const videoWidth = Math.min(width, (maxHeight * 16) / 9);
    return { width: videoWidth, height: (videoWidth * 9) / 16 };
  };
  const full = fit(height);
  const beside = (width - full.width) / 2 >= CLOSE_SIZE + 2 * GAP;
  return {
    video: beside ? full : fit(height - 2 * (inset + CLOSE_SIZE + 2 * GAP)),
    // Beside the video the status bar is hidden and the camera is at a side, so the button goes to the very top.
    close: { top: beside ? GAP : inset + GAP, right: GAP },
  };
}

/**
 * TV and phone: the trailer full screen with sound and YouTube's controls (DECISIONS.md#d-278), closed by Back. TV: OK
 * pauses and plays. Phone: YouTube's controls take the touches and stay on the video's box, the status bar is hidden,
 * and the close button sits beside or above the video (`trailerLayout`). Turning the phone only changes styles, so the
 * trailer plays on.
 */
export function TrailerPlayer({ youtubeId, title, onClose }: { youtubeId: string; title: string; onClose(): void }) {
  const { trailer } = useScreenHost();
  const [paused, setPaused] = useState(false);
  const foreground = useForeground();
  const { failed, report } = useTrailerStatus(onClose);
  const window = useWindowDimensions();
  // The dialog's own size, which can differ from the app window's.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const { width, height } = size ?? window;
  const phone = Platform.isTV ? null : trailerLayout(width, height, StatusBar.currentHeight ?? 0);
  const hidesStatusBar = !!phone && !!trailer;
  useEffect(() => {
    if (!hidesStatusBar) return;
    StatusBar.setHidden(true);
    // The trailer opens from the details, where phones show it.
    return () => StatusBar.setHidden(false);
  }, [hidesStatusBar]);
  if (!trailer) return null;
  return (
    // Without hardware acceleration Android shows no video in a dialog's window.
    <Modal
      visible
      animationType="fade"
      onRequestClose={onClose}
      // Again once the dialog's window is there, as it has a status bar of its own.
      onShow={phone ? () => StatusBar.setHidden(true) : undefined}
      hardwareAccelerated
      statusBarTranslucent
    >
      <View
        style={styles.screen}
        testID="trailer-player"
        accessibilityLabel={t('{title} trailer', { title })}
        onLayout={(event) => setSize(event.nativeEvent.layout)}
      >
        <View style={phone ? [styles.box, phone.video] : styles.video} testID="trailer-video">
          {failed ? (
            <Text style={styles.message}>{t('This trailer is not available.')}</Text>
          ) : (
            <trailer.View
              style={StyleSheet.absoluteFill}
              html={trailerPage(youtubeId, { full: true })}
              paused={paused || !foreground}
              onTrailerState={(event) => report(event.nativeEvent.state)}
            />
          )}
          {/* TV: keeps the focus, and OK reaches it. Unseen, so nothing covers the player. */}
          {Platform.isTV ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              hasTVPreferredFocus
              accessibilityRole="button"
              accessibilityLabel={paused ? t('Play') : t('Pause')}
              onPress={() => setPaused((now) => !now)}
              testID="trailer-ok"
            />
          ) : null}
        </View>
        {phone ? (
          <View style={[styles.close, phone.close]} testID="trailer-close-place">
            <IconButton icon="close" label={t('Close')} size={CLOSE_SIZE} iconSize={24} onPress={onClose} testID="trailer-close" />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  video: { flex: 1, justifyContent: 'center' },
  box: { alignSelf: 'center', justifyContent: 'center' },
  close: { position: 'absolute' },
  message: { color: colors.text, fontSize: fonts.body, textAlign: 'center' },
});

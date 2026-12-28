import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '@iptv/shared';
import { useScreenHost } from '../host';
import { IconButton } from './IconButton';
import { colors, fonts } from './theme';
import { trailerPage } from './trailerPage';
import { useForeground } from './useForeground';
import { useTrailerStatus } from './useTrailerStatus';

/**
 * TV and phone: the trailer full screen with sound and YouTube's controls (DECISIONS.md#d-278), closed by Back. TV: OK
 * pauses and plays. Phone: YouTube's controls take the touches; the close button sits above the video, never over it.
 */
export function TrailerPlayer({ youtubeId, title, onClose }: { youtubeId: string; title: string; onClose(): void }) {
  const { trailer } = useScreenHost();
  const [paused, setPaused] = useState(false);
  const foreground = useForeground();
  const { failed, report } = useTrailerStatus(onClose);
  if (!trailer) return null;
  return (
    // Without hardware acceleration Android shows no video in a dialog's window.
    <Modal visible animationType="fade" onRequestClose={onClose} hardwareAccelerated statusBarTranslucent>
      <View style={styles.screen} testID="trailer-player" accessibilityLabel={t('{title} trailer', { title })}>
        {Platform.isTV ? null : (
          <View style={styles.bar}>
            <IconButton icon="close" label={t('Close')} iconSize={24} onPress={onClose} testID="trailer-close" />
          </View>
        )}
        <View style={styles.video}>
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
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  bar: { alignItems: 'flex-end', padding: 8 },
  video: { flex: 1, justifyContent: 'center' },
  message: { color: colors.text, fontSize: fonts.body, textAlign: 'center' },
});

import { Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AudioDecoderChoice } from '../../modules/tv-media';
import { playbackSettings } from '../appContext';
import { usePlaybackSettings } from '../hooks';
import { colors, fonts } from '../theme';
import { FocusButton } from './FocusButton';
import { t } from '@iptv/shared';

const choices = (): { value: AudioDecoderChoice; label: string; hint: string }[] => [
  {
    value: 'device',
    label: t('Device decoders first'),
    hint: t('Recommended. FFmpeg only for formats the device cannot play; Dolby can still reach a soundbar.'),
  },
  {
    value: 'ffmpeg',
    label: t('FFmpeg first'),
    hint: t('Software decoding; try this when a title has no sound or stops with an audio error.'),
  },
];

/**
 * Account menu → Playback: which audio decoders the player tries first (D-059), applied to the next title; on phones,
 * picture in picture (D-256).
 */
export function PlaybackSettings({ onClose }: { onClose(): void }) {
  const current = usePlaybackSettings((s) => s.audioDecoder);
  const pictureInPicture = usePlaybackSettings((s) => s.pictureInPicture);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <ScrollView style={styles.panel} contentContainerStyle={styles.content} testID="playback-settings">
          <Text style={styles.title}>{t('Audio decoder')}</Text>
          <Text style={styles.text}>{t('Applies to the next title you start.')}</Text>
          {choices().map((choice) => (
            <View key={choice.value} style={styles.choice}>
              <FocusButton
                label={`${current === choice.value ? '✓ ' : ''}${choice.label}`}
                variant={current === choice.value ? 'primary' : 'ghost'}
                hasTVPreferredFocus={current === choice.value}
                testID={`audio-decoder-${choice.value}`}
                onPress={() => void playbackSettings.getState().setAudioDecoder(choice.value)}
              />
              <Text style={styles.hint}>{choice.hint}</Text>
            </View>
          ))}
          {Platform.isTV ? null : (
            <View style={styles.choice}>
              <Text style={styles.title}>{t('Picture in picture')}</Text>
              <FocusButton
                label={`${pictureInPicture ? '✓ ' : ''}${t('Keep playing in a small window')}`}
                variant={pictureInPicture ? 'primary' : 'ghost'}
                testID="picture-in-picture-toggle"
                onPress={() => void playbackSettings.getState().setPictureInPicture(!pictureInPicture)}
              />
              <Text style={styles.hint}>{t('When you leave the app while a video plays.')}</Text>
            </View>
          )}
          <FocusButton label={t('Close')} variant="ghost" onPress={onClose} testID="playback-settings-close" />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 16 },
  panel: {
    width: 420,
    maxWidth: '100%',
    maxHeight: '100%',
    flexGrow: 0,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  content: { padding: 24, gap: 12 },
  title: { color: colors.strong, fontSize: fonts.body, fontWeight: '700' },
  text: { color: colors.text, fontSize: fonts.small },
  choice: { gap: 4 },
  hint: { color: colors.muted, fontSize: fonts.tiny },
});

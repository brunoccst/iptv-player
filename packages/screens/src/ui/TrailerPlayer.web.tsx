import { useEffect, useRef } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { t } from '@iptv/shared';
import { IconButton } from './IconButton';
import { colors, fonts } from './theme';
import { trailerEvent, YOUTUBE_ORIGIN } from './Trailer.web';
import { useTrailerStatus } from './useTrailerStatus';

/**
 * Desktop: the trailer over the whole window with sound and YouTube's controls (DECISIONS.md#d-278). Escape and the
 * close button, above the video and never over it, close it.
 */
export function TrailerPlayer({ youtubeId, title, onClose }: { youtubeId: string; title: string; onClose(): void }) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const { failed, report } = useTrailerStatus(onClose);
  const latest = useRef({ report, onClose });
  latest.current = { report, onClose };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== YOUTUBE_ORIGIN || event.source !== frame.current?.contentWindow) return;
      const what = trailerEvent(event.data);
      if (what) latest.current.report(what);
    };
    // Before the details' own listener, which would close them too.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      latest.current.onClose();
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  const origin = encodeURIComponent(window.location.origin);
  return (
    <Modal visible transparent onRequestClose={onClose}>
      <View style={styles.screen} testID="trailer-player">
        <View style={styles.bar}>
          <IconButton icon="close" label={t('Close trailer')} iconSize={24} onPress={onClose} testID="trailer-close" />
        </View>
        <View style={styles.video}>
          {failed ? (
            <Text style={styles.message}>{t('This trailer is not available.')}</Text>
          ) : (
            <iframe
              ref={frame}
              // Not `title`: that would draw a tooltip over YouTube's player.
              aria-label={t('{title} trailer', { title })}
              src={`${YOUTUBE_ORIGIN}/embed/${encodeURIComponent(youtubeId)}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&origin=${origin}`}
              onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), YOUTUBE_ORIGIN)}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              style={{ width: '100%', height: '100%', border: 0 }}
            />
          )}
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

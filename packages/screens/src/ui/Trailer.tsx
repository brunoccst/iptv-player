import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, AppState, StyleSheet } from 'react-native';
import { t } from '@iptv/shared';
import { useScreenHost, type ScreenHost } from '../host';
import type { TrailerProps } from './flag';
import { trailerPage } from './trailerPage';

const TRAILER_DELAY_MS = 3000;
/** A trailer that has not started playing by then (slow network, blocked) is given up; the backdrop stays. */
const START_TIMEOUT_MS = 15_000;

/**
 * TV and phone: the muted trailer over the hero's backdrop (DECISIONS.md#d-276), once. It stops, and gives the backdrop
 * back, when the user moves down from the hero, something lies over Home or the app is left.
 */
export function Trailer(props: TrailerProps) {
  const { trailer } = useScreenHost();
  if (!trailer || !props.youtubeId) return null;
  return <Player key={props.youtubeId} {...props} youtubeId={props.youtubeId} player={trailer} />;
}

function useForeground() {
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);
  return foreground;
}

function Player({ youtubeId, title, away, player }: TrailerProps & { youtubeId: string; player: NonNullable<ScreenHost['trailer']> }) {
  const covered = player.useCovered();
  const isAway = useSyncExternalStore(away.subscribe, away.get);
  const foreground = useForeground();
  const [phase, setPhase] = useState<'waiting' | 'loading' | 'playing' | 'done'>('waiting');
  const opacity = useRef(new Animated.Value(0)).current;
  const run = !covered && !isAway && foreground && phase !== 'done';
  const done = useCallback(() => setPhase('done'), []);

  useEffect(() => {
    if (!run) return;
    const timer = setTimeout(() => {
      if (player.allowed()) setPhase('loading');
    }, TRAILER_DELAY_MS);
    return () => {
      clearTimeout(timer);
      // Stopped, not finished: it starts over when the user is back.
      setPhase((now) => (now === 'done' ? now : 'waiting'));
    };
  }, [run, player]);

  useEffect(() => {
    if (phase !== 'loading') return;
    const giveUp = setTimeout(done, START_TIMEOUT_MS);
    return () => clearTimeout(giveUp);
  }, [phase, done]);

  useEffect(() => {
    // Not 0: Android need not draw a fully clear view, and the video must run to report that it plays.
    if (phase !== 'playing') return opacity.setValue(0.01);
    Animated.timing(opacity, { toValue: 1, duration: 1000, useNativeDriver: true }).start();
  }, [phase, opacity]);

  if (!run || phase === 'waiting') return null;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.clip, { opacity }]}
      pointerEvents="none"
      accessibilityLabel={t('{title} trailer', { title })}
    >
      <player.View
        style={StyleSheet.absoluteFill}
        html={trailerPage(youtubeId)}
        onTrailerState={(event) => (event.nativeEvent.state === 'playing' ? setPhase('playing') : done())}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } });

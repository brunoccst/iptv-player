import { createContext, useContext, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { t } from '@iptv/shared';
import { FocusButton } from './FocusButton';
import { TrailerPlayer } from './TrailerPlayer';

interface OpenTrailer {
  youtubeId: string;
  title: string;
}

const TrailerHolder = createContext<((trailer: OpenTrailer) => void) | null>(null);
export const TrailerHeldBy = TrailerHolder.Provider;

/**
 * For a page that rebuilds itself when a phone is turned (the details, D-158): it keeps the open trailer above that, so
 * it plays on (DECISIONS.md#d-278). `hold` goes to `TrailerHeldBy`; `player` stays in one place in the page.
 */
export function useHeldTrailer() {
  const [held, hold] = useState<OpenTrailer | null>(null);
  return { hold, player: held ? <TrailerPlayer {...held} onClose={() => hold(null)} /> : null };
}

/** Opens a title's trailer: in the holder where there is one, else here, with `player` to be rendered. */
export function useTrailer(youtubeId: string | null | undefined, title: string) {
  const hold = useContext(TrailerHolder);
  const [open, setOpen] = useState(false);
  return {
    open: () => (hold && youtubeId ? hold({ youtubeId, title }) : setOpen(true)),
    player: open && youtubeId ? <TrailerPlayer youtubeId={youtubeId} title={title} onClose={() => setOpen(false)} /> : null,
  };
}

/** A title's details, next to Play: the trailer full screen with sound, only where there is one (DECISIONS.md#d-278). */
export function TrailerButton({
  youtubeId,
  title,
  style,
}: {
  youtubeId: string | null | undefined;
  title: string;
  style?: StyleProp<ViewStyle>;
}) {
  const trailer = useTrailer(youtubeId, title);
  if (!youtubeId) return null;
  return (
    <>
      <FocusButton label={t('Trailer')} icon="film" testID="details-trailer" onPress={trailer.open} style={style} />
      {trailer.player}
    </>
  );
}

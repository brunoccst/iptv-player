import { useState } from 'react';
import { t } from '@iptv/shared';
import { FocusButton } from './FocusButton';
import { TrailerPlayer } from './TrailerPlayer';

/** A title's details, next to Play: the trailer full screen with sound, only where there is one (DECISIONS.md#d-278). */
export function TrailerButton({ youtubeId, title }: { youtubeId: string | null | undefined; title: string }) {
  const [open, setOpen] = useState(false);
  if (!youtubeId) return null;
  return (
    <>
      <FocusButton label={t('Trailer')} icon="film" testID="details-trailer" onPress={() => setOpen(true)} />
      {open ? <TrailerPlayer youtubeId={youtubeId} title={title} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

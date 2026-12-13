import { createElement } from 'react';
import type { AvatarPicture } from '@iptv/shared';

/** `PictureArt.tsx` for React Native Web (desktop): a plain SVG element, so the desktop needs no react-native-svg. */
export function PictureArt({ picture, size }: { picture: AvatarPicture; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ display: 'block' }}>
      <rect width={100} height={100} fill={picture.background} />
      {picture.shapes.map(({ el, ...attributes }, index) =>
        createElement(el, { key: index, fill: attributes.stroke ? 'none' : undefined, ...attributes }),
      )}
    </svg>
  );
}

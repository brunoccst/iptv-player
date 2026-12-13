import type { ComponentType } from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import type { AvatarPicture } from '@iptv/shared';

const shapes = { circle: Circle, ellipse: Ellipse, path: Path, rect: Rect };

/** A profile picture's art (DECISIONS.md#d-254), filling a `size` square: react-native-svg on TV and phone. */
export function PictureArt({ picture, size }: { picture: AvatarPicture; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width={100} height={100} fill={picture.background} />
      {picture.shapes.map(({ el, ...attributes }, index) => {
        const Shape = shapes[el] as unknown as ComponentType<Record<string, number | string | undefined>>;
        return <Shape key={index} fill={attributes.stroke ? 'none' : undefined} {...attributes} />;
      })}
    </Svg>
  );
}

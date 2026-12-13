import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { avatarColor, avatarPicture } from '@iptv/shared';
import { PictureArt } from './PictureArt';
import { colors, radius } from './theme';

/**
 * A profile's avatar: its picture (DECISIONS.md#d-254), or its colour with the first letter of its name. The same on
 * "Who's watching?", the top nav and the account menu.
 */
export function ProfileAvatar({
  profile,
  size,
  border = 0,
  style,
}: {
  profile: { id: string; name: string; avatarKey?: string | null };
  size: number;
  /** The width of the border `style` gives the box: the art fits inside it, the colour fills under it. */
  border?: number;
  /** Border and focus styles of the box around it. */
  style?: StyleProp<ViewStyle>;
}) {
  const picture = avatarPicture(profile);
  return (
    <View
      testID={picture ? `avatar-picture-${picture.id}` : undefined}
      style={[styles.box, { width: size, height: size, backgroundColor: picture?.background ?? avatarColor(profile) }, style]}
    >
      {picture ? (
        <PictureArt picture={picture} size={size - 2 * border} />
      ) : (
        <Text style={[styles.initial, { fontSize: Math.round(size * 0.38) }]}>{profile.name.charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.strong, fontWeight: '700' },
});

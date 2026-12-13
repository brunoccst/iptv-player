import { t } from '../i18n/i18n';
import { AVATAR_PICTURES, type AvatarPicture } from './avatarPictures';

export { AVATAR_PICTURES, type AvatarPicture, type AvatarShape } from './avatarPictures';

/**
 * Deterministic avatar colour per profile (web and TV). `avatarKey` (if set) is a colour chosen in the profile editor,
 * or a picture's id (DECISIONS.md#d-254); with a picture, the colour falls back to the one from the profile's id.
 */
export const AVATAR_COLORS = ['#e50914', '#1f6feb', '#8250df', '#1a7f37', '#bf8700', '#d63384'];

export function avatarColor(profile: { id: string; avatarKey?: string | null }): string {
  if (profile.avatarKey && AVATAR_COLORS.includes(profile.avatarKey)) return profile.avatarKey;
  const hash = [...profile.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]!;
}

/** The profile's picture, or null when it shows its colour and initial. */
export function avatarPicture(profile: { avatarKey?: string | null }): AvatarPicture | null {
  return AVATAR_PICTURES.find((picture) => picture.id === profile.avatarKey) ?? null;
}

/** A picture's name, in the app's language (for screen readers). */
export function avatarPictureName(picture: AvatarPicture): string {
  const names: Record<string, string> = {
    fox: t('Fox'),
    panda: t('Panda'),
    cat: t('Cat'),
    frog: t('Frog'),
    lion: t('Lion'),
    owl: t('Owl'),
    robot: t('Robot'),
    dino: t('Dinosaur'),
  };
  return names[picture.id] ?? picture.id;
}

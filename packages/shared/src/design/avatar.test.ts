import { describe, expect, it } from 'vitest';
import { AVATAR_COLORS, AVATAR_PICTURES, avatarColor, avatarPicture, avatarPictureName } from './avatar';

describe('profile avatars (D-254)', () => {
  it('finds the picture saved in avatarKey, and none for a colour or nothing', () => {
    expect(avatarPicture({ avatarKey: 'fox' })?.id).toBe('fox');
    expect(avatarPicture({ avatarKey: AVATAR_COLORS[0] })).toBeNull();
    expect(avatarPicture({ avatarKey: null })).toBeNull();
    expect(avatarPicture({ avatarKey: 'unknown' })).toBeNull();
  });

  it('keeps a colour for a profile with a picture, from its id', () => {
    expect(AVATAR_COLORS).toContain(avatarColor({ id: 'p1', avatarKey: 'panda' }));
  });

  it('has eight pictures with their own ids, names, backgrounds and shapes', () => {
    const ids = AVATAR_PICTURES.map((picture) => picture.id);
    expect(ids).toEqual(['fox', 'panda', 'cat', 'frog', 'lion', 'owl', 'robot', 'dino']);
    for (const picture of AVATAR_PICTURES) {
      expect(avatarPictureName(picture)).not.toBe(picture.id);
      expect(picture.background).toMatch(/^#[0-9a-f]{6}$/);
      expect(picture.shapes.length).toBeGreaterThan(3);
      // Fits in avatarKey (at most 64 characters) and never looks like a colour.
      expect(picture.id.length).toBeLessThanOrEqual(64);
      expect(AVATAR_COLORS).not.toContain(picture.id);
    }
  });
});

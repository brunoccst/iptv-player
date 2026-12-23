import { pictureInPictureAllowed } from './pictureInPicture';

const phone = { isTV: false, enabled: true, ready: true, halted: false };

describe('picture in picture entry rule (D-256)', () => {
  it('is allowed on a phone with the setting on and a started video', () => {
    expect(pictureInPictureAllowed(phone)).toBe(true);
  });

  it.each([{ isTV: true }, { enabled: false }, { ready: false }, { halted: true }])('is not allowed with %o', (change) => {
    expect(pictureInPictureAllowed({ ...phone, ...change })).toBe(false);
  });
});

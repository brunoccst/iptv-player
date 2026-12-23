/**
 * Whether the full-screen player may go into picture in picture when the app is left (D-256): phones only, with the
 * setting on, once the video has started and while no message has taken its place. Whether it is playing at that moment
 * is checked natively, where a pause from the small window is known at once.
 */
export function pictureInPictureAllowed(state: { isTV: boolean; enabled: boolean; ready: boolean; halted: boolean }): boolean {
  return !state.isTV && state.enabled && state.ready && !state.halted;
}

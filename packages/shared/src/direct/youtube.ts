/** A YouTube video id: eleven URL-safe characters. */
const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The video id in a provider's `youtube_trailer` (DECISIONS.md#d-276): panels send the plain id or a whole YouTube link
 * (watch?v=, youtu.be, embed, shorts). Anything else means no trailer; the id also goes into the player's page, so
 * nothing but an id may pass.
 */
export function youtubeId(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  if (ID.test(text)) return text;
  const link =
    /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([^?&#/]+)/i.exec(
      text,
    );
  const found = link?.[1];
  return found && ID.test(found) ? found : null;
}

import { describe, expect, it } from 'vitest';
import { youtubeId } from './youtube';

describe('youtubeId', () => {
  it('takes a plain id or a YouTube link', () => {
    for (const value of [
      'dQw4w9WgXcQ',
      ' dQw4w9WgXcQ ',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'http://youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=10',
      'https://youtu.be/dQw4w9WgXcQ?si=abc',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      'm.youtube.com/shorts/dQw4w9WgXcQ',
    ])
      expect(youtubeId(value), value).toBe('dQw4w9WgXcQ');
  });

  it('gives no trailer for anything else', () => {
    for (const value of [
      null,
      undefined,
      '',
      '0',
      'N/A',
      'https://example.com/watch?v=dQw4w9WgXcQ',
      '"><script>a',
      'https://youtu.be/short',
    ])
      expect(youtubeId(value), String(value)).toBeNull();
  });
});

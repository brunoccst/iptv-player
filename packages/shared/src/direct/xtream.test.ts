import { describe, expect, it } from 'vitest';
import { decodeMaybeBase64 } from './base64Text';
import { createXtreamClient, normalizeServerUrl, pageText, type ListPiece, type ListReader, type ListSave } from './xtream';
import type { ApiError } from '../api/errors';
import { appLog } from '../utils/logger';

const credentials = { serverUrl: 'http://panel.test:8080/', username: 'u s', password: 'p&w' };

/** Fake fetch: answers by `action` query parameter and records requested URLs. */
function panel(responses: Record<string, unknown>, status = 200) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const action = new URL(url).searchParams.get('action') ?? 'login';
    return new Response(JSON.stringify(responses[action] ?? null), { status });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}

describe('normalizeServerUrl', () => {
  it.each([
    ['panel.test:8080', 'http://panel.test:8080/'],
    ['https://panel.test/sub/player_api.php', 'https://panel.test/sub/'],
    ['http://panel.test/get.php?username=a', 'http://panel.test/'],
    ['  http://panel.test//  ', 'http://panel.test/'],
  ])('%s → %s', (input, expected) => expect(normalizeServerUrl(input)).toBe(expected));

  it('rejects empty and non-http addresses', () => {
    expect(() => normalizeServerUrl(' ')).toThrow('required');
    expect(() => normalizeServerUrl('ftp://panel.test')).toThrow('http(s)');
  });
});

describe('createXtreamClient', () => {
  it('validates the account and sends credentials plus the User-Agent', async () => {
    const { fetch, calls } = panel({
      login: {
        user_info: { auth: 1, status: 'Active', exp_date: '1893456000', max_connections: '2', allowed_output_formats: ['m3u8', 'ts'] },
        server_info: { url: 'stream.test', port: 80, https_port: '443', server_protocol: 'http', timezone: 'Europe/Berlin' },
      },
    });
    const account = await createXtreamClient(credentials, { fetch, userAgent: 'VLC/3' }).validate();
    expect(account).toEqual({
      status: 'Active',
      expiresAt: '2030-01-01T00:00:00.000Z',
      maxConnections: 2,
      allowedOutputFormats: ['m3u8', 'ts'],
      streamBaseUrl: 'http://stream.test:80/',
      timezone: 'Europe/Berlin',
    });
    expect(calls[0]!.url).toBe('http://panel.test:8080/player_api.php?username=u%20s&password=p%26w');
    expect(calls[0]!.headers['User-Agent']).toBe('VLC/3');
  });

  it('maps rejected logins, inactive accounts and outages to the app error codes', async () => {
    await expect(createXtreamClient(credentials, panel({ login: { user_info: { auth: 0 } } })).validate()).rejects.toMatchObject({
      code: 'invalid_provider_credentials',
    });
    await expect(
      createXtreamClient(credentials, panel({ login: { user_info: { auth: '1', status: 'Expired' } } })).validate(),
    ).rejects.toThrow("'Expired'");
    await expect(createXtreamClient(credentials, panel({}, 503)).movies()).rejects.toMatchObject({ code: 'provider_unavailable' });
    await expect(createXtreamClient(credentials, panel({}, 403)).movies()).rejects.toMatchObject({ code: 'provider_credentials_rejected' });
    const offline = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof globalThis.fetch;
    await expect(createXtreamClient(credentials, { fetch: offline }).movies()).rejects.toMatchObject({ code: 'provider_unavailable' });
  });

  it('reads mixed string/number fields and skips items without ids', async () => {
    const { fetch, calls } = panel({
      get_vod_streams: [
        {
          stream_id: 7,
          name: ' Film ',
          category_id: 3,
          stream_icon: '',
          rating: '7.5',
          added: '1700000000',
          container_extension: 'mkv',
          tmdb: 603,
        },
        { name: 'no id' },
      ],
      get_live_streams: [{ stream_id: '9', name: 'News', num: '4', epg_channel_id: 'news.uk', tv_archive: 1, tv_archive_duration: '3' }],
      get_vod_categories: [{ category_id: 1, category_name: 'Action' }, { category_name: 'broken' }],
    });
    const client = createXtreamClient(credentials, { fetch });
    expect(await client.movies('3')).toEqual([
      {
        id: '7',
        name: 'Film',
        categoryId: '3',
        posterUrl: null,
        rating: 7.5,
        addedAt: '2023-11-14T22:13:20.000Z',
        containerExtension: 'mkv',
        tmdbId: '603',
      },
    ]);
    expect(calls[0]!.url).toContain('action=get_vod_streams&category_id=3');
    expect(await client.liveChannels()).toEqual([
      { id: '9', name: 'News', categoryId: null, number: 4, logoUrl: null, epgChannelId: 'news.uk', hasCatchup: true, catchupDays: 3 },
    ]);
    expect(await client.categories('movie')).toEqual([{ id: '1', name: 'Action', kind: 'movie' }]);
  });

  it('reads movie details, tolerating `info: []`', async () => {
    const withInfo = panel({
      get_vod_info: {
        info: {
          movie_image: 'http://img/p.jpg',
          rating: 8,
          plot: 'Plot',
          actors: 'A, B',
          backdrop_path: 'http://img/b.jpg',
          duration_secs: '5400',
        },
        movie_data: { stream_id: '7', name: 'Film', container_extension: 'mp4' },
      },
    });
    const details = await createXtreamClient(credentials, withInfo).movie('7');
    expect(details).toMatchObject({ plot: 'Plot', cast: 'A, B', durationSeconds: 5400, backdropUrls: ['http://img/b.jpg'] });
    expect(details!.summary).toMatchObject({ id: '7', posterUrl: 'http://img/p.jpg', rating: 8 });

    const emptyInfo = panel({ get_vod_info: { info: [], movie_data: { stream_id: '7', name: 'Film' } } });
    expect(await createXtreamClient(credentials, emptyInfo).movie('7')).toMatchObject({ plot: null, backdropUrls: [] });
    expect(await createXtreamClient(credentials, panel({ get_vod_info: { movie_data: {} } })).movie('7')).toBeNull();
  });

  it.each([
    [
      'object',
      {
        '2': [{ id: 'e3', season: 2, episode_num: 1, title: 'S2E1' }],
        '1': [
          { id: 'e2', season: '1', episode_num: '2' },
          { id: 'e1', season: 1, episode_num: 1, info: { movie_image: 'still' } },
        ],
      },
    ],
    [
      'array',
      [
        [
          { id: 'e2', season: '1', episode_num: '2' },
          { id: 'e1', season: 1, episode_num: 1, info: { movie_image: 'still' } },
        ],
        [{ id: 'e3', season: 2, episode_num: 1, title: 'S2E1' }],
      ],
    ],
  ])('reads series episodes given as an %s, sorted and grouped by season', async (_shape, episodes) => {
    const { fetch } = panel({
      get_series_info: {
        info: { name: 'Show', cover: 'c.jpg', backdrop_path: ['b1', ' '] },
        seasons: [
          { season_number: 1, name: 'First', cover_big: 'big1' },
          { season_number: 3, name: 'Empty' },
        ],
        episodes,
      },
    });
    const details = await createXtreamClient(credentials, { fetch }).seriesDetails('55');
    expect(details!.summary).toMatchObject({ id: '55', name: 'Show', posterUrl: 'c.jpg' });
    expect(details!.backdropUrls).toEqual(['b1']);
    expect(
      details!.seasons.map((season) => [season.number, season.name, season.coverUrl, season.episodes.map((episode) => episode.id)]),
    ).toEqual([
      [1, 'First', 'big1', ['e1', 'e2']],
      [2, 'Season 2', null, ['e3']],
    ]);
    expect(details!.seasons[0]!.episodes[0]!.stillUrl).toBe('still');
  });

  it('decodes base64 short-EPG titles and drops broken programmes', async () => {
    const { fetch } = panel({
      get_short_epg: {
        epg_listings: [
          { title: 'TmV3cyBhdCBTaXg=', description: 'VG9kYXk=', start_timestamp: '1700000000', stop_timestamp: '1700001800' },
          { title: 'Plain title!', start_timestamp: '1700001800', stop_timestamp: '1700003600' },
          { title: 'eA==', start_timestamp: '1700003600', stop_timestamp: '1700003600' },
        ],
      },
    });
    expect(await createXtreamClient(credentials, { fetch }).shortEpg('9', 4)).toEqual([
      { title: 'News at Six', description: 'Today', start: '2023-11-14T22:13:20.000Z', end: '2023-11-14T22:43:20.000Z' },
      { title: 'Plain title!', description: null, start: '2023-11-14T22:43:20.000Z', end: '2023-11-14T23:13:20.000Z' },
    ]);
  });

  it('builds direct playback URLs with escaped credentials and a live format the account allows', () => {
    const client = createXtreamClient(credentials);
    expect(client.playbackUrl('movie', '7', '.MKV', null)).toEqual({
      url: 'http://panel.test:8080/movie/u%20s/p%26w/7.mkv',
      container: 'mkv',
      isLive: false,
      alternateUrls: [],
    });
    const announced = {
      status: 'Active',
      expiresAt: null,
      maxConnections: 1,
      allowedOutputFormats: [],
      streamBaseUrl: 'http://1.2.3.4:80/',
    };
    expect(client.playbackUrl('movie', '7', 'mkv', announced).alternateUrls).toEqual(['http://1.2.3.4:80/movie/u%20s/p%26w/7.mkv']);
    expect(client.playbackUrl('episode', 'e1', 'bad/ext', null).url).toBe('http://panel.test:8080/series/u%20s/p%26w/e1.mp4');
    const tsOnly = { status: 'Active', expiresAt: null, maxConnections: 1, allowedOutputFormats: ['ts'] };
    expect(client.playbackUrl('live', '9', null, tsOnly)).toMatchObject({ container: 'ts', isLive: true });
    expect(client.playbackUrl('live', '9', null, null).container).toBe('m3u8');
  });

  it("builds catch-up addresses in the panel's time zone (issue #226)", () => {
    const client = createXtreamClient(credentials);
    const programme = { start: '2026-10-12T18:30:00.000Z', end: '2026-10-12T19:15:00.000Z' };
    const account = {
      status: 'Active',
      expiresAt: null,
      maxConnections: 1,
      allowedOutputFormats: [],
      streamBaseUrl: 'http://1.2.3.4:80/',
      timezone: 'Europe/Berlin',
    };
    expect(client.playbackUrl('live', '9', null, account, programme)).toEqual({
      url: 'http://panel.test:8080/timeshift/u%20s/p%26w/45/2026-10-12:20-30/9.m3u8',
      container: 'm3u8',
      isLive: true,
      alternateUrls: ['http://1.2.3.4:80/timeshift/u%20s/p%26w/45/2026-10-12:20-30/9.m3u8'],
    });
    // No time zone (or one this device does not know): UTC.
    expect(client.playbackUrl('live', '9', 'ts', null, programme).url).toBe(
      'http://panel.test:8080/timeshift/u%20s/p%26w/45/2026-10-12:18-30/9.ts',
    );
    expect(client.playbackUrl('live', '9', 'ts', { ...account, timezone: 'Nowhere/Land' }, programme).url).toContain('/2026-10-12:18-30/');
    // Only live channels have recordings.
    expect(client.playbackUrl('movie', '7', 'mp4', null, programme).url).toBe('http://panel.test:8080/movie/u%20s/p%26w/7.mp4');
  });

  it('reads past programmes from the data table (issue #226)', async () => {
    const { fetch } = panel({
      get_simple_data_table: {
        epg_listings: [{ title: 'TmV3cw==', start_timestamp: '1700000000', stop_timestamp: '1700001800', has_archive: 1 }],
      },
    });
    expect(await createXtreamClient(credentials, { fetch }).channelEpg('9')).toEqual([
      { title: 'News', description: null, start: '2023-11-14T22:13:20.000Z', end: '2023-11-14T22:43:20.000Z' },
    ]);
  });
});

describe('provider replies', () => {
  const reply = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof globalThis.fetch;

  it('accepts JSON with a byte-order mark or padding', async () => {
    const body = '\uFEFF  {"user_info":{"auth":1,"status":"Active"}}\n';
    expect(await createXtreamClient(credentials, { fetch: reply(body) }).validate()).toMatchObject({ status: 'Active' });
  });

  it('explains what went wrong', async () => {
    await expect(createXtreamClient(credentials, { fetch: reply('<html>Blocked by firewall</html>') }).validate()).rejects.toThrow(
      `panel.test:8080 sent a reply that is not JSON for 'login': "Blocked by firewall".`,
    );
    await expect(createXtreamClient(credentials, { fetch: reply('', 512) }).validate()).rejects.toThrow(
      'panel.test:8080 answered HTTP 512',
    );
    const hang = ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) =>
        init?.signal?.addEventListener('abort', () => reject(new Error('Aborted'))),
      )) as unknown as typeof globalThis.fetch;
    await expect(createXtreamClient(credentials, { fetch: hang, timeoutMs: 10 }).validate()).rejects.toThrow(
      'No answer from panel.test:8080 after 0 s.',
    );
  });

  it("keeps the words of the provider's error page for the banner (DECISIONS.md#d-230)", async () => {
    const page =
      '<div align=center> <h3>Error. Page cannot be displayed. Please contact your service provider for more details.</h3> </div>';
    const error = (await createXtreamClient(credentials, { fetch: reply(page) })
      .validate()
      .catch((caught: unknown) => caught)) as ApiError;
    expect(error.reply).toBe('Error. Page cannot be displayed. Please contact your service provider for more details.');
    expect(error.message).toContain('"Error. Page cannot be displayed. Please contact your service provider for more details."');
    expect(pageText('<html><head><style>p{}</style><script>x()</script></head><body><p>Moved&nbsp;to &lt;new&gt; &#8211; bye</p>')).toBe(
      'Moved to <new> – bye',
    );
    expect(pageText('{"user_info":')).toBeNull();
    expect(pageText('<html><body> </body></html>')).toBeNull();
    expect(pageText(`<p>${'x'.repeat(500)}</p>`)).toHaveLength(300);
  });

  it('tells a provider that answers badly (502) from no answer at all (0), DECISIONS.md#d-227', async () => {
    const status = (fetch: typeof globalThis.fetch) =>
      createXtreamClient(credentials, { fetch, timeoutMs: 10 })
        .validate()
        .catch((error: { status: number }) => error.status);
    expect(await status(reply('<div align=center> <h3>Error. Page cannot be displayed.</h3></div>'))).toBe(502);
    expect(await status(reply('', 503))).toBe(502);
    const refused = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof globalThis.fetch;
    expect(await status(refused)).toBe(0);
  });
});

describe('big lists are read one entry at a time (D-115, #109)', () => {
  /** A reply whose body arrives in small chunks, like a slow provider (and never as one text). */
  const chunked = (body: string, size = 7) =>
    (async () => {
      const bytes = new TextEncoder().encode(body);
      let offset = 0;
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (offset >= bytes.length) return controller.close();
          controller.enqueue(bytes.slice(offset, offset + size));
          offset += size;
        },
      });
      const response = new Response(stream, { status: 200 });
      response.text = () => Promise.reject(new Error('read as one text'));
      return response;
    }) as unknown as typeof globalThis.fetch;

  it('keeps only what the app needs from each movie, series and channel', async () => {
    const movies = Array.from({ length: 500 }, (_, i) => ({
      stream_id: i + 1,
      name: `Film ${i} [ünïcödé]`,
      category_id: '10',
      plot: 'x'.repeat(300),
      backdrop_path: ['http://a/b.jpg'],
    }));
    const client = createXtreamClient(credentials, { fetch: chunked(JSON.stringify([...movies, { name: 'no id' }])) });
    const list = await client.movies();
    expect(list).toHaveLength(500);
    expect(list[499]).toMatchObject({ id: '500', name: 'Film 499 [ünïcödé]', categoryId: '10' });
    expect(list[0]).not.toHaveProperty('plot');

    const series = await createXtreamClient(credentials, {
      fetch: chunked(JSON.stringify([{ series_id: 7, name: 'Show', cover: 'http://c' }, { name: 'no id' }])),
    }).series();
    expect(series).toEqual([expect.objectContaining({ id: '7', name: 'Show', posterUrl: 'http://c' })]);

    const live = await createXtreamClient(credentials, { fetch: chunked('[{"stream_id": 3, "name": "News", "num": 1}]') }).liveChannels();
    expect(live).toEqual([expect.objectContaining({ id: '3', name: 'News', number: 1 })]);
  });

  it('explains a list that is not JSON', async () => {
    await expect(createXtreamClient(credentials, { fetch: chunked('<html>max connections</html>') }).movies()).rejects.toThrow(
      `panel.test:8080 sent a reply that is not JSON for 'get_vod_streams': "max connections".`,
    );
  });
});

describe('decodeMaybeBase64', () => {
  it.each([
    ['TmV3cw==', 'News'],
    ['News', 'News'],
    ['Q2Fmw6k=', 'Café'],
    ['/w==', '/w=='],
    ['AAEC', 'AAEC'],
  ])('%s → %s', (input, expected) => expect(decodeMaybeBase64(input)).toBe(expected));
});

describe('lists read by native code (D-115)', () => {
  /** A fake native reader: serves `pieces` for any list and records what was opened and closed. */
  function nativeReader(pieces: ListPiece[], status = 200, fail?: { code: string; message: string }) {
    const opened: { url: string; headers: Record<string, string>; timeoutMs: number; batchChars: number; save?: ListSave }[] = [];
    const closed: number[] = [];
    let at = 0;
    const reader: ListReader = {
      saves: true,
      open: async (url, headers, timeoutMs, batchChars, _guide, save) => {
        if (fail) throw Object.assign(new Error(fail.message), { code: fail.code });
        opened.push({ url, headers, timeoutMs, batchChars, ...(save ? { save } : {}) });
        return { id: 7, status };
      },
      next: async () => pieces[at++] ?? { kind: 'error', message: 'no more' },
      close: (id) => void closed.push(id),
    };
    return { reader, opened, closed };
  }

  it('gives the same movies, series and channels as reading in JavaScript', async () => {
    const movies = [
      { stream_id: 1, name: 'Film 😀', category_id: '10', plot: 'long' },
      { name: 'no id' },
      { stream_id: 2, name: 'Zwei', category_id: '11' },
    ];
    const text = JSON.stringify(movies);
    const native = nativeReader([
      { kind: 'batch', text: text.slice(1, text.indexOf(',{"name"')) },
      { kind: 'batch', text: text.slice(text.indexOf('{"name"'), -1) },
      { kind: 'end', chars: text.length },
    ]);
    const viaNative = await createXtreamClient(credentials, { listReader: native.reader, userAgent: 'Player/1' }).movies();
    const viaJs = await createXtreamClient(credentials, { fetch: panel({ get_vod_streams: movies }).fetch }).movies();
    expect(viaNative).toEqual(viaJs);
    expect(viaNative.map((movie) => movie.name)).toEqual(['Film 😀', 'Zwei']);
    expect(new URL(native.opened[0]!.url).searchParams.get('action')).toBe('get_vod_streams');
    expect(native.opened[0]).toMatchObject({ headers: { 'User-Agent': 'Player/1' }, batchChars: 500_000 });
    expect(native.closed).toEqual([7]);
  });

  it('reads a reply that is not an array whole, like the JavaScript reader (an object or nothing: no entries)', async () => {
    for (const text of ['{"1": {"series_id": 9, "name": "Show"}}', '']) {
      const native = nativeReader([{ kind: 'whole', text, chars: text.length }]);
      expect(await createXtreamClient(credentials, { listReader: native.reader }).series()).toEqual([]);
    }
  });

  it('gives the usual messages, and always frees the download', async () => {
    const client = (native: ReturnType<typeof nativeReader>) => createXtreamClient(credentials, { listReader: native.reader }).movies();
    const html = nativeReader([{ kind: 'whole', text: '<html>max connections</html>', chars: 28 }]);
    await expect(client(html)).rejects.toThrow(`sent a reply that is not JSON for 'get_vod_streams': "max connections".`);
    const cut = nativeReader([
      { kind: 'batch', text: '{"stream_id":1,"name":"A"}' },
      { kind: 'incomplete', text: '{"stream_id":2', chars: 50 },
    ]);
    await expect(client(cut)).rejects.toThrow('not JSON');
    const broken = nativeReader([{ kind: 'error', message: 'Connection reset' }]);
    await expect(client(broken)).rejects.toThrow('Could not connect to panel.test:8080');
    const denied = nativeReader([], 401);
    await expect(client(denied)).rejects.toThrow('Provider rejected the credentials.');
    const down = nativeReader([], 503);
    await expect(client(down)).rejects.toThrow("panel.test:8080 answered HTTP 503 for 'get_vod_streams'.");
    for (const native of [html, cut, broken, denied, down]) expect(native.closed).toEqual([7]);

    await expect(client(nativeReader([], 200, { code: 'ERR_LIST_TIMEOUT', message: 'timeout' }))).rejects.toThrow(
      'No answer from panel.test:8080 after 30 s.',
    );
    await expect(client(nativeReader([], 200, { code: 'ERR_LIST_CONNECT', message: 'Connection refused' }))).rejects.toThrow(
      'Could not connect to panel.test:8080 (Connection refused).',
    );
  });

  it('has native code save a movie or series list into the library database, with the usual messages (D-135)', async () => {
    const saving = nativeReader([{ kind: 'end', chars: 1234, saved: 3, tmdb: 1, fingerprint: 'n1:abc' }]);
    const client = createXtreamClient(credentials, { listReader: saving.reader });
    expect(client.savesLists).toBe(true);
    expect(await client.saveList('series', 'lib7_r')).toEqual({ saved: 3, tmdb: 1, fingerprint: 'n1:abc' });
    expect(new URL(saving.opened[0]!.url).searchParams.get('action')).toBe('get_series');
    expect(saving.opened[0]!.save).toEqual({ kind: 'series', table: 'lib7_r' });
    expect(saving.closed).toEqual([7]);
    // Against the last library (D-262): native code saves only what changed and says how much it only paired.
    const changed = nativeReader([{ kind: 'end', chars: 1, saved: 3, tmdb: 0, kept: 2 }]);
    expect(await createXtreamClient(credentials, { listReader: changed.reader }).saveList('movie', 'lib8_r', 'lib7')).toEqual({
      saved: 3,
      tmdb: 0,
      fingerprint: null,
      paired: true,
    });
    expect(changed.opened[0]!.save).toEqual({ kind: 'movie', table: 'lib8_r', base: 'lib7' });
    // Where the time went, when native code says (D-259).
    const timed = nativeReader([{ kind: 'end', chars: 1, saved: 1, tmdb: 0, readMs: 900, parseMs: 40, writeMs: 60 }]);
    await createXtreamClient(credentials, { listReader: timed.reader }).saveList('movie', 'lib7_r');
    expect(appLog.entries().map((entry) => entry.message)).toContain(
      'get_vod_streams: waiting for the provider 900 ms, parsing 40 ms, writing 60 ms',
    );
    // With the saving on its own thread (D-264), each step is named.
    const threads = { readMs: 1, splitMs: 2, handMs: 3, oldMs: 4, parseMs: 5, hashMs: 6, writeMs: 7 };
    const two = nativeReader([{ kind: 'end', chars: 1, saved: 1, tmdb: 0, ...threads }]);
    await createXtreamClient(credentials, { listReader: two.reader }).saveList('movie', 'lib7_r');
    expect(appLog.entries().map((entry) => entry.message)).toContain(
      'get_vod_streams: waiting for the provider 1 ms, splitting 2 ms, waiting for the saver 3 ms, reading the saved list 4 ms, parsing 5 ms, hashing 6 ms, writing 7 ms',
    );
    // Not an array, or nothing: nothing saved, as when JavaScript reads it.
    for (const text of ['{"1": {}}', '']) {
      const whole = nativeReader([{ kind: 'whole', text, chars: text.length }]);
      expect(await createXtreamClient(credentials, { listReader: whole.reader }).saveList('movie', 'lib7_r')).toEqual({
        saved: 0,
        tmdb: 0,
        fingerprint: null,
      });
    }
    const save = (native: ReturnType<typeof nativeReader>) =>
      createXtreamClient(credentials, { listReader: native.reader }).saveList('movie', 'x');
    await expect(save(nativeReader([{ kind: 'whole', text: '<html>busy</html>', chars: 17 }]))).rejects.toThrow('not JSON');
    await expect(save(nativeReader([{ kind: 'incomplete', text: '{"stream_id":2', chars: 50 }]))).rejects.toThrow('not JSON');
    await expect(save(nativeReader([{ kind: 'error', message: 'disk full' }]))).rejects.toThrow('Could not connect to panel.test:8080');
    await expect(save(nativeReader([], 401))).rejects.toThrow('Provider rejected the credentials.');
    // A reader that cannot save is never asked to.
    const plain = createXtreamClient(credentials, { listReader: { ...saving.reader, saves: false } });
    expect(plain.savesLists).toBe(false);
    await expect(plain.saveList('movie', 'x')).rejects.toThrow();
  });
});

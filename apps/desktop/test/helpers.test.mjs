import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import {
  asPlayer,
  autostartEntry,
  cleanTexts,
  contentType,
  fillText,
  isNewer,
  isYouTube,
  keyFile,
  lanAddress,
  pairingUrl,
  releaseVersion,
  staticFile,
  vlcArguments,
  vlcCandidates,
  withCors,
} from '../lib/helpers.mjs';

const root = path.resolve('/app/web');

test('serves only files inside the web folder', () => {
  assert.equal(staticFile(root, '/'), path.join(root, 'index.html'));
  assert.equal(staticFile(root, '/assets/app.js?v=1'), path.join(root, 'assets', 'app.js'));
  assert.equal(staticFile(root, '/a%20b.png'), path.join(root, 'a b.png'));
  assert.equal(staticFile(root, '/../secret.txt'), path.join(root, 'secret.txt'));
  assert.equal(staticFile(root, '/%2e%2e/%2e%2e/etc/passwd'), path.join(root, 'etc', 'passwd'));
  assert.equal(staticFile(root, '/..%2f..%2fetc%2fpasswd'), null);
  assert.equal(staticFile(root, '/%E0%A4%A'), null);
  assert.equal(contentType('x/index.html'), 'text/html; charset=utf-8');
  assert.equal(contentType('sw.js'), 'text/javascript; charset=utf-8');
  assert.equal(contentType('movie.bin'), 'application/octet-stream');
});

test('lets the app read provider answers and sends them as a player', () => {
  const origin = 'http://127.0.0.1:47831';
  // `*`: a stream redirected to another host arrives with origin `null`, which the app's own origin does not match.
  assert.deepEqual(withCors({ 'Content-Type': ['video/mp2t'], 'access-control-allow-origin': ['https://x'] }), {
    'Content-Type': ['video/mp2t'],
    'Access-Control-Allow-Origin': ['*'],
    'Access-Control-Allow-Methods': ['GET, HEAD, OPTIONS'],
    'Access-Control-Allow-Headers': ['*'],
    'Access-Control-Expose-Headers': ['*'],
  });
  assert.deepEqual(asPlayer({ Accept: '*/*', 'User-Agent': 'Chrome', Origin: origin, Referer: origin + '/' }, 'VLC/3.0.21'), {
    Accept: '*/*',
    'User-Agent': 'VLC/3.0.21',
  });
});

test('leaves the YouTube trailer player requests alone', () => {
  assert.equal(isYouTube({ url: 'https://www.youtube-nocookie.com/embed/abc' }), true);
  assert.equal(isYouTube({ url: 'https://rr1---sn.googlevideo.com/videoplayback' }), true);
  assert.equal(isYouTube({ url: 'https://www.gstatic.com/x.js', referrer: 'https://www.youtube-nocookie.com/embed/abc' }), true);
  assert.equal(isYouTube({ url: 'https://play.google.com/log', frame: { url: 'https://www.youtube.com/embed/abc' } }), true);
  assert.equal(isYouTube({ url: 'http://provider.example/live/1.ts', referrer: 'http://127.0.0.1:5000/', frame: null }), false);
  assert.equal(isYouTube({ url: 'http://youtube.com.provider.example/a', referrer: '' }), false);
});

test('stores each key in its own file with a safe name', () => {
  assert.equal(keyFile('iptv-player:library:movies'), 'iptv-player%3Alibrary%3Amovies.txt');
  assert.equal(keyFile('../x'), '%2E.%2Fx.txt');
  assert.equal(keyFile('a/b\\c*'), 'a%2Fb%5Cc%2A.txt');
});

test('reads the release version and compares versions', () => {
  assert.equal(releaseVersion('Desktop app 1.2.3. Built from abc (push), version 12.'), '1.2.3');
  assert.equal(releaseVersion('Built from abc'), null);
  assert.equal(isNewer('1.2.4', '1.2.3'), true);
  assert.equal(isNewer('1.10.0', '1.9.9'), true);
  assert.equal(isNewer('2.0.0', '10.0.0'), false);
  assert.equal(isNewer('1.2.3', '1.2.3'), false);
  assert.equal(isNewer(null, '1.0.0'), false);
});

test('finds the home network address for the pairing code', () => {
  const v4 = (address, internal = false) => ({ address, family: 'IPv4', internal });
  assert.equal(
    lanAddress({
      lo: [v4('127.0.0.1', true)],
      'vEthernet (WSL)': [v4('172.20.64.1')],
      'Wi-Fi': [{ address: 'fe80::1', family: 'IPv6', internal: false }, v4('192.168.1.23')],
    }),
    '192.168.1.23',
  );
  assert.equal(lanAddress({ eth0: [v4('169.254.3.4')], docker0: [v4('172.17.0.1')] }), '172.17.0.1');
  assert.equal(lanAddress({ lo: [v4('127.0.0.1', true)] }), null);
});

test('finds VLC in the usual places and on PATH', () => {
  const win = vlcCandidates(
    'win32',
    { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', Path: 'C:\\Tools;D:\\VLC' },
    path.win32.join,
  );
  assert.deepEqual(win.slice(0, 2), ['C:\\Program Files\\VideoLAN\\VLC\\vlc.exe', 'C:\\Program Files (x86)\\VideoLAN\\VLC\\vlc.exe']);
  assert.ok(win.includes('D:\\VLC\\vlc.exe'));
  assert.equal(vlcCandidates('darwin', { HOME: '/Users/me' }, path.posix.join)[0], '/Applications/VLC.app/Contents/MacOS/VLC');
  const linux = vlcCandidates('linux', { PATH: '/usr/local/bin:/usr/bin' }, path.posix.join);
  assert.deepEqual(linux.slice(0, 2), ['/usr/local/bin/vlc', '/usr/bin/vlc']);
  assert.ok(linux.includes('/snap/bin/vlc'));
});

test('VLC gets the stream with the provider User-Agent; only http(s) addresses', () => {
  assert.deepEqual(vlcArguments('http://panel:8080/movie/u/p/1.mkv', 'VLC/3.0.21', 'Heat'), [
    '--http-user-agent=VLC/3.0.21',
    '--meta-title=Heat',
    '--no-one-instance',
    'http://panel:8080/movie/u/p/1.mkv',
  ]);
  // Issue #265: from the saved progress, with the web interface the app reads the time from.
  assert.deepEqual(
    vlcArguments('http://panel/movie/u/p/1.mkv', 'UA', null, { startAt: 600.7, control: { port: 5000, password: 'secret' } }),
    [
      '--http-user-agent=UA',
      '--start-time=600',
      '--extraintf=http',
      '--http-host=127.0.0.1',
      '--http-port=5000',
      '--http-password=secret',
      '--no-one-instance',
      'http://panel/movie/u/p/1.mkv',
    ],
  );
  assert.equal(vlcArguments('file:///etc/passwd', 'UA', 'x'), null);
  assert.equal(vlcArguments('--help', 'UA', 'x'), null);
  assert.equal(vlcArguments('not a url', 'UA', null), null);
});

test('update dialogs use the texts the page sent, English when missing (D-084)', () => {
  const texts = cleanTexts({ 'Version {version} is ready.': 'Version {version} ist bereit.', Later: 42, [`x${'y'.repeat(600)}`]: 'long' });
  assert.deepEqual(Object.keys(texts), ['Version {version} is ready.']);
  assert.equal(fillText(texts, 'Version {version} is ready.', { version: '1.2.3' }), 'Version 1.2.3 ist bereit.');
  assert.equal(fillText(texts, 'Later'), 'Later');
  assert.deepEqual(cleanTexts(null), {});
});

test('sends a scanned code only to a private address of the home network (issue #254)', () => {
  assert.equal(pairingUrl('192.168.1.20', 41234), 'http://192.168.1.20:41234/pair');
  assert.equal(pairingUrl('10.0.0.5', 8080), 'http://10.0.0.5:8080/pair');
  assert.equal(pairingUrl('172.20.1.1', 1), 'http://172.20.1.1:1/pair');
  assert.equal(pairingUrl('8.8.8.8', 80), null);
  assert.equal(pairingUrl('172.32.0.1', 80), null);
  assert.equal(pairingUrl('192.168.1.300', 80), null);
  assert.equal(pairingUrl('example.com', 80), null);
  assert.equal(pairingUrl('192.168.1.20/evil', 80), null);
  assert.equal(pairingUrl('192.168.1.20', 0), null);
  // The paired TV's remote server, for the automatic sync (issue #227); no other path.
  assert.equal(pairingUrl('192.168.1.20', 38127, '/remote'), 'http://192.168.1.20:38127/remote');
  assert.equal(pairingUrl('192.168.1.20', 38127, '/admin'), null);
  assert.equal(pairingUrl('8.8.8.8', 38127, '/remote'), null);
  assert.equal(pairingUrl('192.168.1.20', 70000), null);
});

test('the Linux autostart entry starts the app hidden, with quoted paths', () => {
  const entry = autostartEntry('IPTV Player', ['/opt/IPTV Player/iptv-player']);
  assert.match(entry, /^\[Desktop Entry\]\n/);
  assert.match(entry, /\nName=IPTV Player\n/);
  assert.match(entry, /\nExec="\/opt\/IPTV Player\/iptv-player" "--hidden"\n/);
  assert.match(autostartEntry('X', ['/a/electron', '/b/app']), /\nExec="\/a\/electron" "\/b\/app" "--hidden"\n/);
  assert.match(autostartEntry('X', ['/a/"$x`.AppImage']), /\nExec="\/a\/\\"\\\$x\\`\.AppImage" "--hidden"\n/);
});

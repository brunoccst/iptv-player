// The app itself, started by main.mjs (which shows the rescue window when this file fails to load or start, D-251).
// Desktop app (Windows, macOS, Linux), DECISIONS.md#d-071: the web player in its own window. It talks to the IPTV
// provider directly like the TV app (D-088). The page is served from 127.0.0.1 by this
// process; provider requests get the player User-Agent and CORS headers added here.
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, safeStorage, session, shell, Tray } from 'electron';
import electronUpdater from 'electron-updater';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { createServer, request as httpRequest } from 'node:http';
import { homedir, hostname, networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import {
  asPlayer,
  autostartEntry,
  cleanTexts,
  contentType,
  fillText,
  HIDDEN_ARG,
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
} from './lib/helpers.mjs';
import { openLibraryDb } from './lib/libraryDb.mjs';
import { startRemoteServer } from './lib/remoteServer.mjs';
import { createTranscoder } from './lib/transcoder.mjs';
import { vlcControl, watchVlc } from './lib/vlc.mjs';

const { autoUpdater } = electronUpdater;
const here = path.dirname(fileURLToPath(import.meta.url));
const config = (() => {
  try {
    return JSON.parse(readFileSync(path.join(here, 'build-config.json'), 'utf8'));
  } catch {
    return { appName: 'IPTV Player', appSlug: 'iptv-player', userAgent: 'VLC/3.0.21 LibVLC/3.0.21', updateRepo: '' };
  }
})();
/** Fixed, so the page keeps its origin and with it its saved state (settings, downloads) between starts. */
const PORT = 47831;
const UPDATE_CHECK_DELAY_MS = 15_000;
const RELEASE_TAG = 'desktop';
const RESCUE_TEXTS_FILE = 'rescue-texts.json';
/** Same limit as the TV (PairingServer.kt): sign-in, profiles, progress and My List. */
const MAX_PAIRING_BODY = 8 * 1024 * 1024;
/** The phone gives up after 30 s; the page answers much sooner. */
const PAIRING_ANSWER_TIMEOUT_MS = 45_000;

app.setName(config.appName);
// Tests start the app with a fresh profile folder.
if (process.env.IPTV_DESKTOP_USER_DATA) app.setPath('userData', process.env.IPTV_DESKTOP_USER_DATA);
// The web player (apps/web-player/dist), bundled next to the app or taken from the repository while developing.
const webRoot = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.resolve(here, '../web-player/dist');

// One window: starting the app again brings it to the front.
if (!app.requestSingleInstanceLock()) app.quit();

let window = null;
let appOrigin = '';
/** Downloads go on with the window closed (issue #219, D-187): whether the page has any running, and the tray icon. */
let downloadsActive = false;
let quitting = false;
let tray = null;
/** Start with the computer (issue #309, DECISIONS.md#d-226): closing the window keeps the app in the tray. */
let startWithSystem = false;
/** Translations of the dialogs below, from the page (D-084). */
let texts = {};
const tx = (source, params) => fillText(texts, source, params);
const isApp = (url) => url === appOrigin || url.startsWith(appOrigin + '/');
/**
 * Plays what Chromium cannot decode through the bundled FFmpeg (issue #236, D-189). Packaged, the binary sits outside
 * the app archive (asarUnpack), where it can be started.
 */
// FFmpeg is optional (D-251): a build without it still opens, and only what needs conversion says why it fails.
const ffmpegPath = await import('ffmpeg-static').then(
  (module) => module.default,
  (error) => {
    console.warn(`FFmpeg is missing, conversion is off: ${error?.message ?? error}`);
    return null;
  },
);
const transcodeRoot = path.join(app.getPath('temp'), `${config.appSlug}-transcode`);
const transcoder = ffmpegPath
  ? createTranscoder({
      ffmpeg: ffmpegPath.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`),
      root: transcodeRoot,
      userAgent: config.userAgent,
      readPage,
      onLog: (line) => console.warn(`Conversion: ${line}`),
    })
  : null;

/** Download reads the page answers (issue #270): id → resolve. */
const pageReads = new Map();
let lastPageRead = 0;

/**
 * A piece of a download for FFmpeg (issue #270): the page reads it through its Service Worker, which decrypts it
 * (D-024), and answers with `iptv:offline-answer`.
 */
function readPage(downloadPath, start) {
  return new Promise((resolve, reject) => {
    if (!window || window.webContents.isDestroyed()) return reject(new Error('No page'));
    const id = ++lastPageRead;
    const timer = setTimeout(() => {
      pageReads.delete(id);
      reject(new Error('The page did not answer'));
    }, 30_000);
    pageReads.set(id, (answer) => {
      clearTimeout(timer);
      resolve(answer);
    });
    window.webContents.send('iptv:offline-read', { id, path: downloadPath, start });
  });
}

/** Serves the web player on 127.0.0.1 (a secure context: offline downloads need it). */
function startServer() {
  const server = createServer((request, response) => {
    if (request.url?.startsWith('/transcode/')) return void serveConversion(request.url, response);
    let file = staticFile(webRoot, request.url ?? '/');
    if (file && !(existsSync(file) && statSync(file).isFile())) file = path.join(webRoot, 'index.html');
    if (!file || !existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': contentType(file),
      // index.html and the Service Worker must be fresh after an update; the rest has hashed names.
      'Cache-Control': /(index\.html|sw\.js)$/.test(file) ? 'no-cache' : 'max-age=31536000, immutable',
    });
    createReadStream(file).pipe(response);
  });
  return new Promise((resolve, reject) => {
    server.once('error', (error) => {
      if (error.code !== 'EADDRINUSE') return reject(error);
      // Another program uses the port: any free one (this start then has fresh page storage; sign-in is kept).
      console.warn(`Port ${PORT} is in use; using a free port.`);
      server.listen(0, '127.0.0.1', () => resolve(server.address().port));
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server.address().port));
  });
}

/** A converted stream's playlists and segments (D-189), subtitles too (D-236), only while its conversion runs. */
async function serveConversion(url, response) {
  const subtitles = await transcoder?.subtitles(url);
  if (subtitles?.body) return response.writeHead(200, { 'Content-Type': subtitles.type, 'Cache-Control': 'no-store' }).end(subtitles.body);
  const file = transcoder?.file(url);
  if (!file || !existsSync(file)) return response.writeHead(404).end();
  const playlist = file.endsWith('.m3u8');
  response.writeHead(200, {
    'Content-Type': playlist ? 'application/vnd.apple.mpegurl' : 'video/mp4',
    'Cache-Control': 'no-store',
  });
  createReadStream(file).pipe(response);
}

/** Provider requests look like a player and may be read by the page (CORS). */
function prepareSession() {
  const external = { urls: ['http://*/*', 'https://*/*'] };
  session.defaultSession.webRequest.onBeforeSendHeaders(external, (details, callback) => {
    if (isApp(details.url) || isYouTube(details)) return callback({});
    callback({ requestHeaders: asPlayer(details.requestHeaders, config.userAgent) });
  });
  session.defaultSession.webRequest.onHeadersReceived(external, (details, callback) => {
    if (isApp(details.url) || isYouTube(details)) return callback({});
    const answer = { responseHeaders: withCors(details.responseHeaders) };
    // Providers do not answer CORS preflights; the page never sends anything that needs one, but just in case.
    if (details.method === 'OPTIONS') answer.statusLine = 'HTTP/1.1 204 No Content';
    callback(answer);
  });
}

/** Storage for the page: `secure` encrypted by the system (Windows DPAPI, macOS Keychain, Linux secret store). */
function registerStorage() {
  const folders = { secure: path.join(app.getPath('userData'), 'secure'), data: path.join(app.getPath('userData'), 'data') };
  const encrypt = safeStorage.isEncryptionAvailable();
  if (!encrypt) console.warn('No system encryption available: the sign-in is stored unencrypted.');

  ipcMain.handle('iptv:storage', async (event, kind, operation, key, value) => {
    if (!isApp(event.senderFrame?.url ?? '') || !(kind in folders) || typeof key !== 'string') throw new Error('Not allowed');
    const file = path.join(folders[kind], keyFile(key));
    const secure = kind === 'secure' && encrypt;
    switch (operation) {
      case 'get':
        try {
          const bytes = await readFile(file);
          return secure ? safeStorage.decryptString(bytes) : bytes.toString('utf8');
        } catch {
          return null;
        }
      case 'set': {
        await mkdir(folders[kind], { recursive: true });
        // Written next to it first, so a crash never leaves half a file.
        await writeFile(file + '.tmp', secure ? safeStorage.encryptString(String(value)) : String(value));
        await rename(file + '.tmp', file);
        return null;
      }
      case 'remove':
        await rm(file, { force: true });
        return null;
      default:
        throw new Error('Unknown storage operation');
    }
  });
  // The library database (D-121): the same two calls as the TV app's native module, with JSON text.
  const libraryDb = openLibraryDb(path.join(app.getPath('userData'), 'library.db'));
  app.on('will-quit', () => libraryDb.close());
  ipcMain.handle('iptv:db', (event, operation, first, second) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    if (operation === 'run') return void libraryDb.run(String(first));
    if (operation === 'query') return libraryDb.query(String(first), String(second));
    throw new Error('Unknown database operation');
  });
  ipcMain.on('iptv:info', (event) => {
    event.returnValue = { version: app.getVersion(), platform: process.platform };
  });
}

/**
 * Phone-to-computer pairing, the TV's protocol (D-060): while the page shows the QR code, a small HTTP server
 * listens on the home network (random port) at /pair. Each request body goes to the page, which checks the one-time
 * key, merges and answers (packages/shared/src/pairing); the answer goes back to the phone.
 */
function registerPairing() {
  let server = null;
  const waiting = new Map();
  let nextId = 1;

  const answer = (id, status, body = '') => {
    const response = waiting.get(id);
    if (!response) return;
    waiting.delete(id);
    response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(body);
  };
  const stop = () => {
    server?.close();
    server = null;
    for (const id of [...waiting.keys()]) answer(id, 410);
  };
  const fromApp = (event) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
  };

  ipcMain.handle('iptv:pairing-start', async (event) => {
    fromApp(event);
    stop();
    const host = lanAddress(networkInterfaces());
    if (!host) return { host: null, port: 0, key: '' };
    const sender = event.sender;
    const current = createServer((request, response) => {
      if (request.method !== 'POST' || !request.url?.startsWith('/pair')) {
        response.writeHead(404).end();
        return;
      }
      const length = Number(request.headers['content-length']);
      if (!(length > 0 && length <= MAX_PAIRING_BODY)) {
        response.writeHead(413).end();
        request.resume();
        return;
      }
      const chunks = [];
      let size = 0;
      request.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_PAIRING_BODY) request.destroy();
        else chunks.push(chunk);
      });
      request.on('end', () => {
        const id = nextId++;
        waiting.set(id, response);
        sender.send('iptv:pairing-request', { id, body: Buffer.concat(chunks).toString('utf8') });
        setTimeout(() => answer(id, 504), PAIRING_ANSWER_TIMEOUT_MS);
      });
    });
    const port = await new Promise((resolve, reject) => {
      current.once('error', reject);
      current.listen(0, '0.0.0.0', () => resolve(current.address().port));
    });
    server = current;
    return { host, port, key: randomBytes(32).toString('base64') };
  });
  ipcMain.handle('iptv:pairing-respond', (event, id, status, body) => {
    fromApp(event);
    answer(Number(id), Number(status), String(body ?? ''));
  });
  ipcMain.handle('iptv:pairing-stop', (event) => {
    fromApp(event);
    stop();
  });
  // Scanning with the webcam (issue #254): the page sends to the other device from here, since device servers send no
  // CORS headers. Only to a private address of the home network.
  // The automatic sync with the paired TV (issue #227) goes to its remote server (/remote) the same way.
  ipcMain.handle('iptv:pairing-send', async (event, host, port, body, path = '/pair') => {
    fromApp(event);
    const url = pairingUrl(host, Number(port), path);
    if (!url) throw new Error('Not a home network address');
    const payload = Buffer.from(String(body), 'utf8');
    return new Promise((resolve, reject) => {
      const request = httpRequest(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length },
          // A TV that is off: the sync tries the next port soon (D-061 tries five).
          timeout: path === '/remote' ? 5_000 : 30_000,
        },
        (response) => {
          const chunks = [];
          let size = 0;
          response.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_PAIRING_BODY) request.destroy(new Error('Answer too large'));
            else chunks.push(chunk);
          });
          response.on('end', () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
          response.on('error', reject);
        },
      );
      request.on('timeout', () => request.destroy(new Error('Timed out')));
      request.on('error', reject);
      request.end(payload);
    });
  });
  app.on('before-quit', stop);
}

/** The TV's remote ports (packages/shared/src/pairing/remote.ts, REMOTE_PORTS). */
const REMOTE_PORTS = [38127, 38128, 38129, 38130, 38131];

/**
 * The computer as a sync hub (issue #268, DECISIONS.md#d-240): while the page is signed in, phones that scanned this
 * computer's code sync with it like with the TV, also with the window closed (the app in the tray). The page opens
 * each request with the phone's key and answers.
 */
function registerRemote() {
  let remote = null;
  const waiting = new Map();
  let nextId = 1;
  const fromApp = (event) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
  };
  const stop = () => {
    remote?.close();
    remote = null;
    waiting.clear();
  };
  ipcMain.handle('iptv:remote-start', async (event) => {
    fromApp(event);
    if (remote) return { port: remote.port, name: hostname() };
    const sender = event.sender;
    remote = await startRemoteServer({
      ports: REMOTE_PORTS,
      maxBody: MAX_PAIRING_BODY,
      onRequest: (body, reply) => {
        const id = nextId++;
        waiting.set(id, reply);
        if (sender.isDestroyed()) return reply(503);
        sender.send('iptv:remote-request', { id, body });
      },
    });
    return { port: remote.port, name: hostname() };
  });
  ipcMain.handle('iptv:remote-respond', (event, id, status, body) => {
    fromApp(event);
    const reply = waiting.get(Number(id));
    waiting.delete(Number(id));
    reply?.(Number(status), String(body ?? ''));
  });
  ipcMain.handle('iptv:remote-stop', (event) => {
    fromApp(event);
    stop();
  });
  app.on('before-quit', stop);
}

function createWindow(hidden = false) {
  window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    backgroundColor: '#141414',
    title: config.appName,
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true },
  });
  if (hidden) toBackground();
  else window.once('ready-to-show', () => window.show());
  // Links to other sites open in the browser; the window only ever shows the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!isApp(url)) event.preventDefault();
  });
  // No menu bar: Ctrl+Shift+I (Cmd+Option+I) opens the developer tools for diagnostics, F11 toggles full screen.
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const devtools = (input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i';
    if (devtools || (input.meta && input.alt && input.key.toLowerCase() === 'i')) window.webContents.toggleDevTools();
    else if (input.key === 'F11') window.setFullScreen(!window.isFullScreen());
    else return;
    event.preventDefault();
  });
  // Closing the window while downloads run hides it instead: the page keeps downloading (D-024 storage stays as it is).
  // With "Start with the computer" on, it always does, so guide reminders still show (issue #309).
  window.on('close', (event) => {
    if (quitting || !(downloadsActive || startWithSystem)) return;
    event.preventDefault();
    toBackground();
  });
  window.on('closed', () => (window = null));
  void window.loadURL(appOrigin + '/');
}

/**
 * Background downloads (issue #219, DECISIONS.md#d-187): the hidden window keeps downloading, unthrottled; a tray icon
 * opens it again or quits (unfinished downloads come back paused). The app quits when the downloads end.
 */
function toBackground() {
  if (!window) return;
  window.hide();
  window.webContents.setBackgroundThrottling(false);
  window.webContents.send('iptv:background');
  if (tray) return;
  const icon = nativeImage.createFromPath(path.join(webRoot, 'icon-192.png')).resize({ width: 32, height: 32 });
  tray = new Tray(icon);
  trayTooltip();
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: tx('Open'), click: showWindow },
      { label: tx('Quit'), click: () => quit() },
    ]),
  );
  tray.on('click', showWindow);
}

function trayTooltip() {
  tray?.setToolTip(`${config.appName}: ${tx(downloadsActive ? 'Downloading in the background' : 'Running in the background')}`);
}

/**
 * Start with the computer (issue #309, DECISIONS.md#d-226): the system starts the app at sign-in with HIDDEN_ARG, in
 * the tray. Windows and macOS through the login items; Linux through an XDG autostart entry. Kept in a file in the
 * app's data, read before the window opens.
 */
const startupSettingFile = () => path.join(app.getPath('userData'), 'start-with-system.txt');
const autostartFile = () =>
  path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), '.config'), 'autostart', `${config.appSlug}.desktop`);

async function setStartWithSystem(on) {
  // While developing, the program is Electron and needs the app folder.
  const args = app.isPackaged ? [] : [app.getAppPath()];
  if (process.platform === 'linux') {
    const program = app.isPackaged && process.env.APPIMAGE ? process.env.APPIMAGE : process.execPath;
    if (on) {
      await mkdir(path.dirname(autostartFile()), { recursive: true });
      await writeFile(autostartFile(), autostartEntry(config.appName, [program, ...args]));
    } else await rm(autostartFile(), { force: true });
  } else {
    app.setLoginItemSettings({ openAtLogin: on, openAsHidden: on, path: process.execPath, args: [...args, HIDDEN_ARG] });
  }
  await writeFile(startupSettingFile(), on ? 'on' : 'off');
  startWithSystem = on;
}

/** Started at sign-in: the argument (Windows, Linux), or macOS's login item. */
function startedBySystem() {
  if (process.argv.includes(HIDDEN_ARG)) return true;
  if (process.platform !== 'darwin') return false;
  const login = app.getLoginItemSettings();
  return Boolean(login.wasOpenedAsHidden || login.wasOpenedAtLogin);
}

function showWindow() {
  tray?.destroy();
  tray = null;
  if (!window) return createWindow();
  window.webContents.setBackgroundThrottling(true);
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function quit() {
  quitting = true;
  tray?.destroy();
  tray = null;
  app.quit();
}

/**
 * Updates (D-073). About 15 s after start, and from account menu → Check for updates: the `desktop` release says
 * which version is newest. On Windows and with the Linux AppImage the app downloads the installer itself (checked
 * against the SHA-512 in latest.yml) and restarts into the new version: a file the app downloads has no "downloaded
 * from the internet" mark, so Windows does not ask the SmartScreen question again. macOS (unsigned) and the .deb
 * open the download page instead.
 */
const selfUpdates = () =>
  app.isPackaged &&
  Boolean(config.updateRepo) &&
  (process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE));
const skippedFile = () => path.join(app.getPath('userData'), 'update-skipped.txt');
const readSkipped = () => (existsSync(skippedFile()) ? readFileSync(skippedFile(), 'utf8').trim() : '');
let updating = false;

async function checkForUpdate(manual = false) {
  if (!config.updateRepo || updating || !window) {
    if (manual && !config.updateRepo) await message(tx('This build does not check for updates.'));
    return;
  }
  updating = true;
  // An automatic check that fails (offline) stays quiet; a failed install the user asked for does not.
  let installing = false;
  try {
    const latest = selfUpdates() ? await latestFromFeed() : await latestFromRelease();
    if (!latest || !isNewer(latest.version, app.getVersion())) {
      if (manual) await message(tx('You have the newest version ({version}).', { version: app.getVersion() }));
      return;
    }
    if (!manual && latest.version === readSkipped()) return;
    const { response: choice } = await dialog.showMessageBox(window, {
      type: 'info',
      title: tx('App update'),
      message: tx('Version {version} is available (you have {current}).', { version: latest.version, current: app.getVersion() }),
      detail: latest.install
        ? tx('The app downloads it and restarts with the new version. Your data stays.')
        : tx('The download page opens in your browser. Install the new version over this one; your data stays.'),
      buttons: [latest.install ? tx('Install now') : tx('Download'), tx('Later')],
      defaultId: 0,
      cancelId: 1,
    });
    if (choice !== 0) {
      await writeFile(skippedFile(), latest.version);
      return;
    }
    installing = true;
    if (latest.install) await latest.install();
    else await shell.openExternal(releasePage());
  } catch (error) {
    console.warn(`Update failed: ${error?.message ?? error}`);
    if (manual || installing) {
      const { response: choice } = await dialog.showMessageBox(window, {
        type: 'warning',
        title: tx('App update'),
        message: tx('The update did not work.'),
        detail: `${error?.message ?? error}\n\n${tx('You can download the new version from the release page instead.')}`,
        buttons: [tx('Open the download page'), tx('Close')],
        defaultId: 0,
        cancelId: 1,
      });
      if (choice === 0) await shell.openExternal(releasePage());
    }
  } finally {
    updating = false;
    window?.setProgressBar(-1);
  }
}

const releasePage = () => `https://github.com/${config.updateRepo}/releases/tag/${RELEASE_TAG}`;
const message = (text) => (window ? dialog.showMessageBox(window, { type: 'info', title: tx('App update'), message: text }) : null);

/** Windows and AppImage: electron-updater reads latest.yml from the release (generic feed, fixed file names). */
async function latestFromFeed() {
  // Tests point the app at a local copy of the release.
  if (process.env.IPTV_DESKTOP_UPDATE_FEED) autoUpdater.setFeedURL({ provider: 'generic', url: process.env.IPTV_DESKTOP_UPDATE_FEED });
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  const result = await autoUpdater.checkForUpdates();
  const version = result?.updateInfo?.version;
  if (!version) return null;
  return {
    version,
    async install() {
      // The taskbar shows the progress, and the page a banner with the percentage, until the download ends or fails.
      const showProgress = (percent) => {
        window?.setProgressBar(percent === null ? -1 : percent / 100);
        window?.webContents.send('iptv:update-progress', percent === null ? null : { version, percent });
      };
      const onProgress = ({ percent }) => showProgress(Math.max(0, Math.min(100, percent)));
      showProgress(0);
      autoUpdater.on('download-progress', onProgress);
      try {
        await autoUpdater.downloadUpdate();
      } finally {
        autoUpdater.off('download-progress', onProgress);
        showProgress(null);
      }
      const { response: now } = await dialog.showMessageBox(window, {
        type: 'info',
        title: tx('App update'),
        message: tx('Version {version} is ready.', { version }),
        detail: tx('The app closes, installs it in the same folder and opens again.'),
        buttons: [tx('Restart now'), tx('When I close the app')],
        defaultId: 0,
        cancelId: 1,
      });
      if (now === 0) {
        // Silent: no setup wizard, the same folder; then the new version starts.
        setImmediate(() => autoUpdater.quitAndInstall(true, true));
      } else {
        autoUpdater.autoInstallOnAppQuit = true;
      }
    },
  };
}

/** macOS and .deb: the version from the release notes ("Desktop app X.Y.Z"). */
async function latestFromRelease() {
  const response = await net.fetch(`https://api.github.com/repos/${config.updateRepo}/releases/tags/${RELEASE_TAG}`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) throw new Error(`GitHub answered HTTP ${response.status}`);
  const version = releaseVersion((await response.json()).body);
  return version ? { version, install: null } : null;
}

app.on('second-instance', () => {
  if (window) showWindow();
});

/** Resolves when the app is up; main.mjs shows the rescue window if it fails (D-251). */
export const started = app.whenReady().then(async () => {
  // macOS keeps its standard menu (copy/paste, quit); Windows and Linux have none.
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  appOrigin = `http://127.0.0.1:${await startServer()}`;
  prepareSession();
  registerStorage();
  registerPairing();
  registerRemote();
  try {
    startWithSystem = readFileSync(startupSettingFile(), 'utf8').trim() === 'on';
  } catch {
    startWithSystem = false;
  }
  createWindow(startWithSystem && startedBySystem());
  setTimeout(() => void checkForUpdate(), UPDATE_CHECK_DELAY_MS);
  // The update dialogs' texts in the app's language (D-084), sent by the page when the language changes.
  ipcMain.handle('iptv:set-texts', (event, value) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    texts = cleanTexts(value);
    // The rescue window (rescue.mjs) shows these when the app cannot start.
    void writeFile(path.join(app.getPath('userData'), RESCUE_TEXTS_FILE), JSON.stringify(texts)).catch(() => undefined);
  });
  ipcMain.handle('iptv:downloads-active', (event, active) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    downloadsActive = active === true;
    trayTooltip();
    // Hidden for the downloads, and they ended: done, unless the app stays in the tray (issue #309).
    if (!downloadsActive && !startWithSystem && tray && window && !window.isVisible()) quit();
  });
  ipcMain.handle('iptv:startup', async (event, on) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    if (typeof on === 'boolean') await setStartWithSystem(on);
    return startWithSystem;
  });
  // A reminder's notification was clicked (issue #309): bring the window back, from the tray too.
  ipcMain.handle('iptv:show', (event) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    showWindow();
  });
  ipcMain.handle('iptv:check-updates', (event) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    void checkForUpdate(true);
  });
  // "Open in VLC", like the TV's "open in another player" (D-057): VLC plays the stream with the provider
  // User-Agent from `startAt` seconds. Only http(s) addresses; returns 'vlc', or 'none' when VLC is not installed.
  // With a `watchId`, where VLC stops goes back to the page as 'iptv:vlc-progress' (issue #265, DECISIONS.md#d-191).
  ipcMain.handle('iptv:open-external', async (event, url, title, startAt, watchId) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    const watch = typeof watchId === 'string' && watchId.length <= 64 ? watchId : null;
    const control = watch ? await vlcControl() : null;
    const args = vlcArguments(String(url ?? ''), config.userAgent, title ? String(title) : null, {
      startAt: Math.max(0, Number(startAt) || 0),
      control,
    });
    if (!args) throw new Error('Not a stream address');
    const vlc = vlcCandidates(process.platform, process.env).find((file) => existsSync(file));
    if (!vlc) return 'none';
    const child = spawn(vlc, args, { detached: true, stdio: 'ignore' });
    child.unref();
    const sender = event.sender;
    if (control)
      watchVlc(child, control, (progress) => {
        if (!sender.isDestroyed()) sender.send('iptv:vlc-progress', { id: watch, ...progress });
      });
    return 'vlc';
  });
  // Conversion of what Chromium cannot decode (D-189): what a stream holds, start (also for a seek), stop.
  ipcMain.handle('iptv:transcode', (event, operation, value) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    if (!transcoder) throw new Error(tx('Video conversion is not available in this installation. Update the app to fix it.'));
    if (operation === 'probe') return transcoder.probe(String(value ?? ''));
    if (operation === 'start' && value && typeof value === 'object')
      return transcoder.start({
        url: String(value.url ?? ''),
        probe: value.probe ?? null,
        at: Math.max(0, Number(value.at) || 0),
        live: value.live === true,
        copyVideo: value.copyVideo === true,
        audio: Math.max(0, Math.floor(Number(value.audio) || 0)),
      });
    if (operation === 'frame' && value && typeof value === 'object')
      return transcoder.frame({ url: String(value.url ?? ''), at: Math.max(0, Number(value.at) || 0), hdr: value.hdr === true });
    if (operation === 'stop') return transcoder.stopAll();
    throw new Error('Unknown operation');
  });
  ipcMain.handle('iptv:offline-answer', (event, id, answer) => {
    if (!isApp(event.senderFrame?.url ?? '')) throw new Error('Not allowed');
    const resolve = pageReads.get(id);
    if (!resolve) return;
    pageReads.delete(id);
    resolve({
      status: Number(answer?.status) || 502,
      contentType: typeof answer?.contentType === 'string' ? answer.contentType : null,
      total: Number.isFinite(answer?.total) ? answer.total : null,
      data: answer?.data instanceof Uint8Array ? Buffer.from(answer.data) : Buffer.alloc(0),
    });
  });
  app.on('activate', () => {
    if (!window || !window.isVisible()) showWindow();
  });
});

// Left over from a start that did not quit cleanly.
void rm(transcodeRoot, { recursive: true, force: true }).catch(() => undefined);
app.on('will-quit', () => void transcoder?.close());

app.on('before-quit', () => {
  quitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Render a shot to MP4 (or one PNG still) with no Remotion and no npm packages:
// a headless Chrome or Edge draws the frames (page.html), this script pipes them into FFmpeg and mixes the voice lines.
//
//   node anime25/render/render.mjs shots/hello.json out/hello.mp4
//   node anime25/render/render.mjs shots/hello.json out/hello.png --still 2.5
//   options: --from <frame> --to <frame>   (part of a shot)     --software   (no graphics card: SwiftShader, ~40x slower)
//            --browser "<path to chrome.exe or msedge.exe>"     --crf 18
// Run it from the project folder (the folder that holds shots/ and characters/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {startServer} from './server.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); if (i < 0) return def; const v = args[i + 1]; args.splice(i, 2); return v; };
const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const still = opt('--still'), from = opt('--from'), to = opt('--to'), browserOpt = opt('--browser'), crf = opt('--crf', '18');
const software = flag('--software');
const [shotArg, outArg] = args;
if (!shotArg || !outArg) {
  console.log('usage: node anime25/render/render.mjs <shot.json> <out.mp4 | out.png --still SECONDS> [--from F --to F] [--software]');
  process.exit(1);
}
const root = process.cwd();
const shotPath = path.resolve(shotArg), outPath = path.resolve(outArg);
if (!fs.existsSync(shotPath)) { console.error('No shot file at ' + shotPath); process.exit(1); }
if (!shotPath.startsWith(root)) { console.error('Run this from the project folder: the shot file must be inside it.'); process.exit(1); }
const shot = JSON.parse(fs.readFileSync(shotPath, 'utf8'));
const fps = shot.fps ?? 30;
fs.mkdirSync(path.dirname(outPath), {recursive: true});
const SELF_DIR = path.dirname(fileURLToPath(import.meta.url));
const pageUrl = '/' + path.relative(root, path.join(SELF_DIR, 'page.html')).split(path.sep).join('/');
const shotUrl = '/' + path.relative(root, shotPath).split(path.sep).join('/');

// ------------------------------------------------------------ find tools
const which = (cmd) => {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], {encoding: 'utf8'});
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null;
};
const findBrowser = () => {
  const env = browserOpt ?? process.env.CHROME_PATH;
  if (env) return env;
  const L = process.env.LOCALAPPDATA ?? '', P = process.env.PROGRAMFILES ?? 'C:\\Program Files', P86 = process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)';
  const c = process.platform === 'win32'
    ? [`${P}\\Google\\Chrome\\Application\\chrome.exe`, `${P86}\\Google\\Chrome\\Application\\chrome.exe`, `${L}\\Google\\Chrome\\Application\\chrome.exe`,
      `${P86}\\Microsoft\\Edge\\Application\\msedge.exe`, `${P}\\Microsoft\\Edge\\Application\\msedge.exe`]
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium']
      : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map(which).filter(Boolean);
  return c.find((p) => p && fs.existsSync(p)) ?? null;
};
const browser = findBrowser();
if (!browser) { console.error('No Chrome or Edge found. Install Google Chrome, or pass --browser "<path to chrome>".'); process.exit(1); }
const ffmpeg = process.env.FFMPEG_PATH ?? which('ffmpeg');
if (!still && !ffmpeg) { console.error('FFmpeg not found. Install it (Windows: winget install Gyan.FFmpeg) and open a new terminal.'); process.exit(1); }

// ------------------------------------------------------------ FFmpeg: PNG frames in, voice lines mixed, H.264 out
const total = Math.round(shot.duration * fps);
const f0 = Number(from ?? 0), f1 = Math.min(total, Number(to ?? total));
let ff = null, ffDone = null;
if (!still) {
  const a = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
  const audio = [...(shot.say ?? []).map((s) => ({file: s.wav, at: s.at - f0 / fps, gain: s.gain ?? 1})),
    ...(shot.music ? [{file: shot.music.file, at: -f0 / fps, gain: shot.music.gain ?? 0.3}] : [])];
  const filters = [];
  audio.forEach((x, k) => {
    a.push('-i', path.resolve(root, x.file));
    const d = Math.max(0, Math.round(x.at * 1000)), trim = x.at < 0 ? `atrim=start=${-x.at},asetpts=PTS-STARTPTS,` : '';
    filters.push(`[${k + 1}:a]${trim}adelay=${d}|${d},volume=${x.gain}[a${k}]`);
  });
  if (audio.length) {
    a.push('-filter_complex', `${filters.join(';')};${audio.map((_, k) => `[a${k}]`).join('')}amix=inputs=${audio.length}:normalize=0[aout]`,
      '-map', '0:v', '-map', '[aout]', '-c:a', 'aac', '-b:a', '256k');
  }
  a.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', crf, '-preset', 'medium', '-t', String((f1 - f0) / fps), '-movflags', '+faststart', outPath);
  ff = spawn(ffmpeg, a, {stdio: ['pipe', 'inherit', 'inherit']});
  ffDone = new Promise((ok, no) => ff.on('close', (c) => (c === 0 ? ok() : no(new Error('ffmpeg exited with code ' + c)))));
}

// ------------------------------------------------------------ the server receives frames from the page
const t0 = Date.now();
let received = 0, finish, fail;
const done = new Promise((ok, no) => { finish = ok; fail = no; });
const body = (req) => new Promise((ok) => { const b = []; req.on('data', (d) => b.push(d)); req.on('end', () => ok(Buffer.concat(b))); });
const server = await startServer(root, 0, async (req, res) => {
  if (!req.url.startsWith('/__')) return false;
  const data = await body(req);
  if (req.url.startsWith('/__frame')) {
    if (still) fs.writeFileSync(outPath, data);
    else if (!ff.stdin.write(data)) await new Promise((ok) => ff.stdin.once('drain', ok));
    received++;
    if (received === 1 && !still) console.log(`Scene ready after ${((Date.now() - t0) / 1000).toFixed(0)} s, rendering frames...`);
    if (!still && (received % fps === 0 || received === f1 - f0)) {
      const sec = (Date.now() - t0) / 1000;
      process.stdout.write(`\rframe ${received}/${f1 - f0}  (${sec.toFixed(0)} s)   `);
    }
  } else if (req.url.startsWith('/__done')) finish();
  else if (req.url.startsWith('/__error')) fail(new Error('the page failed:\n' + data.toString()));
  res.writeHead(200); res.end('ok');
  return true;
});
const port = server.address().port;

// ------------------------------------------------------------ headless browser
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'anime25-'));
const url = `http://127.0.0.1:${port}${pageUrl}?shot=${encodeURIComponent(shotUrl)}&mode=${still ? 'still' : 'render'}` +
  (still ? `&t=${still}` : `&from=${f0}&to=${f1}`);
const flags = ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars',
  ...(software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']), url];
console.log(`${still ? 'Still' : 'Render'}: ${path.relative(root, shotPath)} -> ${path.relative(root, outPath)}  (${still ? 't=' + still + ' s' : f1 - f0 + ' frames'})`);
console.log(shot.scene === 'clearing' ? 'Starting the browser (the clearing scene paints itself once first)...' : 'Starting the browser...');
const chrome = spawn(browser, flags, {stdio: 'ignore'});
chrome.on('exit', (c) => fail(new Error('the browser closed early (code ' + c + ')')));
const cleanup = () => { try { chrome.removeAllListeners('exit'); chrome.kill(); } catch {} server.close(); setTimeout(() => { try { fs.rmSync(profile, {recursive: true, force: true}); } catch {} }, 1500); };

try {
  await done;
  if (ff) { ff.stdin.end(); await ffDone; }
  console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${outPath}`);
  cleanup();
} catch (e) {
  console.error('\n' + String(e?.message ?? e));
  if (!software && /WebGL/i.test(String(e?.message))) console.error('No WebGL2 on the graphics card in headless mode: add --software to render without it (slower).');
  if (ff) { try { ff.stdin.end(); } catch {} }
  cleanup();
  process.exit(1);
}

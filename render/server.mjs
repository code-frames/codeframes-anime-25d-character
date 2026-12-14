// A tiny static server for the project folder (no npm packages). It serves .ts files to the browser as JavaScript
// by stripping their types with Node's own stripTypeScriptTypes (Node 22.13+), and resolves extensionless imports
// ("./params" -> "./params.ts"). render.mjs adds a few /__ routes on top to receive the rendered frames.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import * as nodeModule from 'node:module';
import {fileURLToPath} from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.css': 'text/css', '.svg': 'image/svg+xml',
};

// the type stripper prints an "experimental" warning once; keep the terminal clean
process.removeAllListeners('warning');
process.on('warning', (w) => { if (w.name !== 'ExperimentalWarning') console.warn(w); });

const strip = nodeModule.stripTypeScriptTypes;
const cache = new Map();
const toJs = (file) => {
  if (!strip) throw new Error('This needs Node 22.13 or newer (it uses node:module stripTypeScriptTypes). Check with: node --version');
  const st = fs.statSync(file), hit = cache.get(file);
  if (hit && hit.m === st.mtimeMs) return hit.js;
  const js = strip(fs.readFileSync(file, 'utf8'), {mode: 'strip'});
  cache.set(file, {m: st.mtimeMs, js});
  return js;
};

const resolveFile = (root, urlPath) => {
  const p = path.normalize(path.join(root, decodeURIComponent(urlPath)));
  if (!p.startsWith(path.normalize(root))) return null;            // never outside the project
  for (const c of [p, p + '.ts', path.join(p, 'index.ts'), path.join(p, 'index.html')])
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  return null;
};

/** start serving `root`; `routes(req, res)` may handle a request first (return true when it did) */
export function startServer(root, port = 0, routes) {
  const server = http.createServer(async (req, res) => {
    try {
      if (routes && (await routes(req, res))) return;
      const u = new URL(req.url, 'http://x');
      const file = resolveFile(root, u.pathname);
      if (!file) { res.writeHead(404); res.end('not found: ' + u.pathname); return; }
      const ext = path.extname(file).toLowerCase();
      const body = ext === '.ts' ? toJs(file) : fs.readFileSync(file);
      res.writeHead(200, {'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'no-store'});
      res.end(body);
    } catch (e) {
      res.writeHead(500, {'content-type': 'text/plain'});
      res.end(String(e?.stack ?? e));
      console.error(String(e?.message ?? e));
    }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}

// run directly: a preview server.  node anime25/render/server.mjs [port]
const SELF = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  const root = process.cwd(), port = Number(process.argv[2] ?? 5125);
  const here = path.relative(root, path.dirname(SELF)).split(path.sep).join('/');
  await startServer(root, port);
  console.log(`Preview server for ${root}`);
  console.log(`Open: http://localhost:${port}/${here}/page.html?shot=/shots/hello.json`);
  console.log('(change the shot= part to any shot file; Ctrl+C stops the server)');
}

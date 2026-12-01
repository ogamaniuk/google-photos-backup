// Local stand-in for a storage bucket. The extension PUTs each original here,
// the same way it will later PUT to R2/S3/Azure. Files land in ../backup/.
// Zero dependencies: node receiver/server.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

// Where backups go: BACKUP_DIR (e.g. an external drive), else ../backup.
const root = path.resolve(process.env.BACKUP_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'backup'));
const port = Number(process.argv[2] || 8787);
fs.mkdirSync(root, { recursive: true });
const indexFile = path.join(root, 'index.jsonl');
const logFile = path.join(root, 'run.log');

const stats = { started: Date.now(), files: 0, bytes: 0, errors: 0 };
const MIN_FREE = Number(process.env.MIN_FREE_GB || 2) * 1e9;

// Only the browser extension (and local tools with no Origin, like curl) may
// talk to the receiver. Without this, any web page you visit could list or
// write files here through your browser.
function allowedOrigin(origin) {
  return !origin || /^(chrome|moz)-extension:\/\//.test(origin);
}

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && allowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
  }
}

// What the dashboard shows about the destination: the folder, what is in it,
// and free disk space (the full library can be hundreds of GB).
function info() {
  let files = 0, bytes = 0;
  if (fs.existsSync(indexFile)) {
    const seen = new Map();
    for (const l of fs.readFileSync(indexFile, 'utf8').split('\n')) {
      if (!l) continue;
      try { const r = JSON.parse(l); seen.set(r.key, r.size); } catch { /* partial line */ }
    }
    files = seen.size;
    for (const v of seen.values()) bytes += v || 0;
  }
  let free = null, disk = null;
  try { const st = fs.statfsSync(root); free = st.bavail * st.bsize; disk = st.blocks * st.bsize; } catch { /* unsupported */ }
  return { root, layout: 'one folder per month (YYYY-MM), original file names', files, bytes, free, disk, platform: process.platform };
}

// Open the backup folder, or reveal one stored file (selected in Explorer /
// Finder). Only paths inside the backup folder are accepted.
function openFolder(rel) {
  let target = root, select = false;
  if (rel) {
    const p = path.resolve(root, rel);
    if (p.startsWith(root + path.sep) && fs.existsSync(p)) { target = p; select = true; }
  }
  const [cmd, args] = process.platform === 'win32' ? ['explorer.exe', select ? [`/select,${target}`] : [target]]
    : process.platform === 'darwin' ? ['open', select ? ['-R', target] : [target]] : ['xdg-open', [select ? path.dirname(target) : target]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
}

function safe(name) {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 180) || 'unnamed';
}

http.createServer(async (req, res) => {
  if (!allowedOrigin(req.headers.origin)) { res.statusCode = 403; return res.end('origin not allowed'); }
  cors(req, res);
  if (req.method === 'OPTIONS') return res.end();
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'PUT' && url.pathname === '/item') {
      // Never fill the drive: refuse uploads when less than MIN_FREE is left.
      let free = Infinity;
      try { const st = fs.statfsSync(root); free = st.bavail * st.bsize; } catch { /* unsupported */ }
      if (free < MIN_FREE) {
        req.resume();
        res.statusCode = 507;
        return res.end(JSON.stringify({ error: 'disk full', free, root }));
      }
      // ?key=<mediaKey>&name=<filename>&dir=<yyyy-mm>
      const key = url.searchParams.get('key');
      const dir = path.join(root, safe(url.searchParams.get('dir') || 'unknown'));
      fs.mkdirSync(dir, { recursive: true });
      // Prefix with a short media key so two IMG_0001.JPG never collide.
      const file = path.join(dir, `${safe(key).slice(-10)}_${safe(url.searchParams.get('name') || key)}`);
      const tmp = file + '.part';
      await pipeline(req, fs.createWriteStream(tmp));
      fs.renameSync(tmp, file);
      const size = fs.statSync(file).size;
      stats.files++; stats.bytes += size;
      fs.appendFileSync(indexFile, JSON.stringify({ key, file: path.relative(root, file), size, at: new Date().toISOString(), meta: url.searchParams.get('meta') }) + '\n');
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ ok: true, size, file: path.relative(root, file), path: file }));
    }
    if (req.method === 'GET' && url.pathname === '/have') {
      // What is already stored, so a rerun (even from a fresh browser) skips it.
      // Only counts entries whose file is still on disk. ?full=1 adds sizes.
      const have = new Map();
      if (fs.existsSync(indexFile)) {
        for (const l of fs.readFileSync(indexFile, 'utf8').split('\n')) {
          if (!l) continue;
          const r = JSON.parse(l);
          if (fs.existsSync(path.join(root, r.file))) have.set(r.key, r.size);
        }
      }
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify(url.searchParams.has('full')
        ? [...have].map(([key, size]) => ({ key, size }))
        : [...have.keys()]));
    }
    if (req.method === 'POST' && url.pathname === '/pull') {
      // The browser only hands over the item's download link; Node fetches the
      // bytes itself, with no Google cookies. Body: {key, url, dir, meta}
      let body = '';
      for await (const c of req) body += c;
      const job = JSON.parse(body);
      const t0 = Date.now();
      const r = await fetch(job.url, { redirect: 'follow' });
      if (!r.ok) {
        res.statusCode = 502;
        return res.end(JSON.stringify({ ok: false, status: r.status, finalHost: new URL(r.url).host }));
      }
      const cd = r.headers.get('content-disposition') || '';
      const m = cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
      const type = r.headers.get('content-type') || '';
      const ext = (type.split('/')[1] || 'bin').split(';')[0].replace('jpeg', 'jpg').replace('quicktime', 'mov');
      const name = m ? decodeURIComponent(m[1]) : `${job.key.slice(-12)}.${ext}`;
      const dir = path.join(root, safe(job.dir || 'unknown'));
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${safe(job.key).slice(-10)}_${safe(name)}`);
      await pipeline(r.body, fs.createWriteStream(file + '.part'));
      fs.renameSync(file + '.part', file);
      const size = fs.statSync(file).size;
      stats.files++; stats.bytes += size;
      fs.appendFileSync(indexFile, JSON.stringify({ key: job.key, file: path.relative(root, file), size, at: new Date().toISOString(), meta: job.meta }) + '\n');
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ ok: true, size, type, ms: Date.now() - t0, finalHost: new URL(r.url).host }));
    }
    if (req.method === 'PUT' && url.pathname === '/listing') {
      await pipeline(req, fs.createWriteStream(path.join(root, 'listing.json')));
      return res.end('ok');
    }
    if (req.method === 'POST' && url.pathname === '/log') {
      let body = '';
      for await (const c of req) body += c;
      fs.appendFileSync(logFile, `${new Date().toISOString()} ${body}\n`);
      if (body.includes('"error"')) stats.errors++;
      return res.end('ok');
    }
    if (req.method === 'GET' && url.pathname === '/info') {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify(info()));
    }
    if (req.method === 'POST' && url.pathname === '/open') {
      openFolder(url.searchParams.get('file'));
      return res.end('ok');
    }
    if (req.method === 'GET' && url.pathname === '/stats') {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ ...stats, mb: +(stats.bytes / 1e6).toFixed(1) }));
    }
    res.statusCode = 404; res.end('not found');
  } catch (e) {
    stats.errors++;
    fs.appendFileSync(logFile, `${new Date().toISOString()} receiver error ${e.stack}\n`);
    res.statusCode = 500; res.end(String(e));
  }
}).listen(port, '127.0.0.1', () => console.log(`receiver on http://127.0.0.1:${port} -> ${root}`));

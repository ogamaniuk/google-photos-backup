import * as gp from './gphotos.js';

const RECEIVER = 'http://127.0.0.1:8787';
const $ = (id) => document.getElementById(id);
globalThis.gp = gp; // for poking at it from DevTools

let stopRequested = false;
let library = null; // items from the last listing

const status = (s) => { $('status').textContent = s; };
function out(line) {
  $('out').textContent = `${new Date().toLocaleTimeString()}  ${line}\n` + $('out').textContent;
}
async function log(event, data = {}) {
  try {
    await fetch(`${RECEIVER}/log`, { method: 'POST', body: JSON.stringify({ event, ...data }) });
  } catch { /* receiver down: page still shows it */ }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mb = (b) => (b / 1e6).toFixed(1);

async function guard(name, fn) {
  stopRequested = false;
  for (const b of document.querySelectorAll('button:not(#stop)')) b.disabled = true;
  try { await fn(); } catch (e) {
    status(`${name} failed`);
    out(`ERROR ${e.message}`);
    await log('error', { step: name, message: e.message, stack: e.stack });
  } finally {
    for (const b of document.querySelectorAll('button')) b.disabled = false;
  }
}

// ---------- 1. list the whole library (metadata only) ----------

async function listLibrary() {
  try { await fetch(`${RECEIVER}/stats`); } catch {
    throw new Error('Local receiver is not running at 127.0.0.1:8787 (node receiver/server.mjs).');
  }
  const t = await gp.getTokens(true);
  out(`signed in, session via ${t.mode}`);
  await log('session', { mode: t.mode });

  const t0 = performance.now();
  const items = [];
  const seen = new Set();
  let page = null, pages = 0;
  do {
    const r = await gp.listPage(page);
    pages++;
    if (pages === 1) {
      // Keep one raw page so the parser can be checked against the real shape.
      await log('raw-first-page', { shape: r.shape, next: r.next, sample: JSON.stringify(r.data).slice(0, 20000) });
    }
    let fresh = 0;
    for (const it of r.items) if (!seen.has(it.key)) { seen.add(it.key); items.push(it); fresh++; }
    page = r.next;
    status(`listing: ${items.length} items, ${pages} pages`);
    if (pages % 10 === 0) out(`listed ${items.length} items (${pages} pages)`);
    if (!fresh) break; // safety: a page with nothing new means we're looping
    await sleep(250); // be gentle
  } while (page && !stopRequested);

  const secs = (performance.now() - t0) / 1000;
  library = items;
  const videos = items.filter((i) => i.video).length;
  const live = items.filter((i) => i.live).length;
  const oldest = items.reduce((m, i) => (i.taken && i.taken < m ? i.taken : m), Infinity);
  const summary = {
    items: items.length, videos, live, photos: items.length - videos, pages,
    seconds: +secs.toFixed(1), itemsPerSec: +(items.length / secs).toFixed(0),
    oldest: Number.isFinite(oldest) ? new Date(oldest).toISOString().slice(0, 10) : null,
    complete: !page, stopped: stopRequested,
  };
  await fetch(`${RECEIVER}/listing`, { method: 'PUT', body: JSON.stringify(items) });
  await log('listing-done', summary);
  out(`LISTING ${JSON.stringify(summary)}`);
  status(`listed ${items.length} items in ${secs.toFixed(1)} s`);
}

// ---------- 2. back up a sample of originals ----------

async function backupSample() {
  if (!library) await listLibrary();
  const n = Math.max(1, Number($('n').value) || 200);
  const par = Math.min(8, Math.max(1, Number($('par').value) || 3));
  const have = new Set(await (await fetch(`${RECEIVER}/have`)).json());
  const todo = library.filter((i) => !have.has(i.key)).slice(0, n);
  out(`backing up ${todo.length} items (${have.size} already stored), ${par} in parallel`);

  const t0 = performance.now();
  const stats = { done: 0, failed: 0, bytes: 0, dlMs: 0, upMs: 0, photos: { n: 0, bytes: 0 }, videos: { n: 0, bytes: 0 }, types: {} };
  let next = 0;

  async function worker() {
    while (next < todo.length && !stopRequested) {
      const item = todo[next++];
      try {
        const a = performance.now();
        const { blob, name, type } = await gp.downloadOriginal(item);
        const b = performance.now();
        const d = item.taken ? new Date(item.taken) : null;
        const dir = d ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}` : 'unknown';
        const qs = new URLSearchParams({ key: item.key, name, dir, meta: JSON.stringify({ taken: item.taken, w: item.w, h: item.h, video: item.video, live: item.live, type }) });
        const up = await fetch(`${RECEIVER}/item?${qs}`, { method: 'PUT', body: blob });
        if (!up.ok) throw new Error(`receiver HTTP ${up.status}`);
        const c = performance.now();
        stats.done++; stats.bytes += blob.size; stats.dlMs += b - a; stats.upMs += c - b;
        const bucket = item.video ? stats.videos : stats.photos;
        bucket.n++; bucket.bytes += blob.size;
        stats.types[type] = (stats.types[type] || 0) + 1;
      } catch (e) {
        stats.failed++;
        out(`ERROR ${item.key}: ${e.message}`);
        await log('error', { step: 'item', key: item.key, video: item.video, message: e.message });
      }
      const secs = (performance.now() - t0) / 1000;
      status(`${stats.done}/${todo.length} done, ${mb(stats.bytes)} MB, ${(stats.bytes / 1e6 / secs).toFixed(1)} MB/s, ${(stats.done / secs).toFixed(2)} items/s`);
      if (stats.done && stats.done % 25 === 0) out(`progress ${stats.done}/${todo.length}, ${mb(stats.bytes)} MB`);
    }
  }
  await Promise.all(Array.from({ length: par }, worker));

  const secs = (performance.now() - t0) / 1000;
  const avgBytes = stats.done ? stats.bytes / stats.done : 0;
  // Extrapolate to the whole library using this sample's mix and speed.
  const total = library.length;
  const report = {
    sample: todo.length, done: stats.done, failed: stats.failed, parallel: par,
    seconds: +secs.toFixed(1),
    MB: +mb(stats.bytes),
    MBps: +(stats.bytes / 1e6 / secs).toFixed(2),
    itemsPerSec: +(stats.done / secs).toFixed(2),
    avgItemMB: +(avgBytes / 1e6).toFixed(2),
    photos: { n: stats.photos.n, avgMB: stats.photos.n ? +(stats.photos.bytes / stats.photos.n / 1e6).toFixed(2) : 0 },
    videos: { n: stats.videos.n, avgMB: stats.videos.n ? +(stats.videos.bytes / stats.videos.n / 1e6).toFixed(2) : 0 },
    downloadShare: +(stats.dlMs / (stats.dlMs + stats.upMs || 1)).toFixed(2),
    types: stats.types,
    library: total,
    estLibraryGB: +((avgBytes * total) / 1e9).toFixed(1),
    estLibraryHours: stats.done ? +((total / (stats.done / secs)) / 3600).toFixed(1) : null,
    stopped: stopRequested,
  };
  await log('sample-done', report);
  out(`REPORT ${JSON.stringify(report, null, 2)}`);
  status(`done: ${stats.done} items, ${mb(stats.bytes)} MB in ${secs.toFixed(0)} s`);
}

$('list').onclick = () => guard('list', listLibrary);
$('sample').onclick = () => guard('sample', backupSample);
$('stop').onclick = () => { stopRequested = true; status('stopping after current items…'); };
status('ready');
log('runner-opened', { ua: navigator.userAgent });

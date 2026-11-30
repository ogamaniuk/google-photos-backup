// Talks to the same internal endpoints the photos.google.com web app uses,
// with the user's own signed-in session. Undocumented: expect to patch this file
// when Google changes the web app. Parsing is deliberately heuristic (find the
// media-item arrays by shape) so small layout changes don't break it.

const ORIGIN = 'https://photos.google.com';
let tokens = null;
let viaTab = null; // set when the extension page can't use the session directly
let reqid = Math.floor(Math.random() * 90000) + 10000;

// ---------- session ----------

function pickTokens(html) {
  const pick = (k) => (html.match(new RegExp(`"${k}":"([^"]*)"`)) || [])[1];
  const at = pick('SNlM0e');
  // oPEP7c is the signed-in account's email in the page's WIZ_global_data.
  return at ? { at, fsid: pick('FdrFJe'), bl: pick('cfb2h'), account: pick('oPEP7c') || null } : null;
}

// Fallback path: a content script inside an open photos.google.com tab makes
// the same-origin requests for us (see content.js).
async function findPhotosTab() {
  const tabs = await chrome.tabs.query({ url: 'https://photos.google.com/*' });
  for (const t of tabs) {
    try {
      const pong = await chrome.tabs.sendMessage(t.id, { type: 'ping' });
      if (pong === 'pong') return t.id;
    } catch { /* tab loaded before the extension: no content script */ }
  }
  return null;
}

async function pageFetch(url, init) {
  if (viaTab != null) {
    const r = await chrome.tabs.sendMessage(viaTab, { type: 'fetch', url, init });
    if (r.error) throw new Error(r.error);
    return r; // {ok,status,text}
  }
  const res = await fetch(url, { credentials: 'include', ...init });
  return { ok: res.ok, status: res.status, text: await res.text() };
}

export async function getTokens(force = false) {
  if (tokens && !force) return tokens;
  viaTab = null;
  let html = '';
  try {
    const res = await fetch(`${ORIGIN}/`, { credentials: 'include', redirect: 'manual' });
    if (res.type !== 'opaqueredirect') html = await res.text();
  } catch { /* fall through to tab path */ }
  tokens = pickTokens(html);
  if (tokens) { tokens.mode = 'extension-page'; return tokens; }

  const tabId = await findPhotosTab();
  if (tabId == null) {
    throw new Error('Not signed in from the extension page, and no Google Photos tab is open. Open https://photos.google.com/ in a tab (reload it if it was already open), then try again.');
  }
  viaTab = tabId;
  const r = await pageFetch(`${ORIGIN}/`, {});
  tokens = pickTokens(r.text);
  if (!tokens) throw new Error('Google Photos tab is open but not signed in.');
  tokens.mode = 'photos-tab';
  return tokens;
}

// ---------- batchexecute RPC ----------

export async function rpc(rpcid, args, sourcePath = '/') {
  const t = await getTokens();
  reqid += 100000;
  const qs = new URLSearchParams({
    rpcids: rpcid, 'source-path': sourcePath, 'f.sid': t.fsid, bl: t.bl,
    hl: 'en', _reqid: String(reqid), rt: 'c',
  });
  const body = new URLSearchParams({
    'f.req': JSON.stringify([[[rpcid, JSON.stringify(args), null, 'generic']]]),
    at: t.at,
  }).toString();
  const r = await pageFetch(`${ORIGIN}/_/PhotosUi/data/batchexecute?${qs}`, {
    method: 'POST', body,
    headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
  });
  if (!r.ok) throw new Error(`${rpcid} HTTP ${r.status}: ${r.text.slice(0, 300)}`);
  return parseBatch(r.text, rpcid);
}

// Response is ")]}'" then length-prefixed JSON chunks; the payload sits in a
// ["wrb.fr", rpcid, "<json string>", ...] entry.
export function parseBatch(text, rpcid) {
  for (const line of text.split('\n')) {
    if (!line.startsWith('[')) continue;
    let arr;
    try { arr = JSON.parse(line); } catch { continue; }
    for (const e of arr) {
      if (Array.isArray(e) && e[0] === 'wrb.fr' && e[1] === rpcid) {
        if (e[2] == null) throw new Error(`${rpcid} returned no data: ${JSON.stringify(e).slice(0, 300)}`);
        return JSON.parse(e[2]);
      }
    }
  }
  throw new Error(`${rpcid}: no payload in response: ${text.slice(0, 300)}`);
}

// ---------- library listing ----------

// A media item looks like ["AF1Qip…", ["https://lh3.googleusercontent.com/…", w, h, …], takenMs, …].
function findItems(node, out) {
  if (!Array.isArray(node)) return;
  if (typeof node[0] === 'string' && node[0].startsWith('AF1Qip') &&
      Array.isArray(node[1]) && typeof node[1][0] === 'string' && node[1][0].startsWith('https://')) {
    out.push(node);
    return;
  }
  for (const c of node) findItems(c, out);
}

function toItem(n) {
  const json = JSON.stringify(n);
  const ext = n.at(-1) && typeof n.at(-1) === 'object' && !Array.isArray(n.at(-1)) ? n.at(-1) : {};
  return {
    key: n[0],
    url: n[1][0],
    w: n[1][1],
    h: n[1][2],
    taken: typeof n[2] === 'number' ? n[2] : null,
    video: '76647426' in ext || json.includes('"76647426"'),
    live: '146008172' in ext || json.includes('"146008172"'),
  };
}

// Library pages, newest first. Several argument shapes are tried once because the
// internal API is undocumented; the one that works is remembered.
const LIST_ARGS = [
  (page) => [page, null, 500, null, 1, 3],
  (page) => [page, null, null, null, 1],
  (page) => [page, null, null, null, 1, 1],
];
let listShape = null;

export async function listPage(pageToken = null) {
  const shapes = listShape != null ? [listShape] : LIST_ARGS.map((_, i) => i);
  let lastErr;
  for (const i of shapes) {
    try {
      const data = await rpc('lcxiM', LIST_ARGS[i](pageToken));
      const raw = [];
      findItems(data?.[0] ?? data, raw);
      if (!raw.length && pageToken == null && i < LIST_ARGS.length - 1) { lastErr = new Error(`shape ${i}: no items`); continue; }
      listShape = i;
      const next = typeof data?.[1] === 'string' && data[1] ? data[1] : null;
      return { items: raw.map(toItem), next, shape: i, data };
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// ---------- originals ----------

// "=s0-d-I" returns the stored original photo byte-for-byte (checked against the
// size Google records). "=d" is NOT the original: it is a re-encoded JPEG.
// "=dv" is the video; it is cross-origin without CORS, so it only works from the
// extension (host permissions), not from page context. Both need the session
// cookies: without them Google answers with a sign-in page.
export async function downloadOriginal(item, signal) {
  const url = item.url + (item.video ? '=dv' : '=s0-d-I');
  const res = await fetch(url, { credentials: 'include', signal });
  if (!res.ok) {
    const e = new Error(`download HTTP ${res.status}`);
    e.stale = [403, 404, 410].includes(res.status);
    throw e;
  }
  const type = res.headers.get('content-type') || '';
  if (type.startsWith('text/html')) {
    // Google answers a signed-out request with its sign-in page.
    const e = new Error('Google returned a sign-in page instead of the file');
    e.session = true;
    throw e;
  }
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const m = cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  const extFromType = (type.split('/')[1] || 'bin').split(';')[0].replace('jpeg', 'jpg');
  const name = m ? decodeURIComponent(m[1]) : `${item.key.slice(-12)}.${extFromType}`;
  return { blob, name, type };
}

// ---------- source interface used by engine.js ----------

export const source = {
  async session() { tokens = null; return getTokens(true); },

  // Estimate the library size without listing it. Listing can start "before
  // date T" and a probe older than the oldest item returns nothing in ~0.25 s:
  // 1) bisect for the oldest item, 2) sample how dense the library is at 12
  // points in time, 3) integrate. olderThan(ts) lets the scan refine it live.
  async estimate() {
    const now = Date.now();
    const probe = async (T) => {
      const d = await rpc('lcxiM', [null, Math.round(T), 500, null, 1, 3]);
      const raw = [];
      findItems(d?.[0] ?? d, raw);
      const ts = raw.map((n) => n[2]).filter((x) => typeof x === 'number');
      return { T, n: ts.length, min: ts.length ? Math.min(...ts) : null, complete: !(typeof d?.[1] === 'string' && d[1]) };
    };
    // 1) oldest item: find T where "items before T" is a non-empty, complete page
    let lo = Date.UTC(1990, 0, 1), hi = now, oldest = null;
    for (let i = 0; i < 24 && oldest == null; i++) {
      const p = await probe((lo + hi) / 2);
      if (!p.n) lo = p.T;
      else if (p.complete) oldest = p.min;
      else hi = p.T;
      if (hi - lo < 86400_000) oldest = hi; // within a day is good enough
    }
    if (oldest == null) throw new Error('could not find the oldest item');
    // 2) density samples (items per ms), measured just before each T
    const K = 12, span = now - oldest;
    const Ts = Array.from({ length: K }, (_, k) => oldest + (span * (k + 1)) / K);
    const samples = [];
    for (let i = 0; i < Ts.length; i += 4) {
      const ps = await Promise.all(Ts.slice(i, i + 4).map(probe));
      for (const p of ps) {
        if (!p.n) continue;
        if (p.complete) samples.push({ at: (oldest + p.T) / 2, d: p.n / Math.max(1, p.T - oldest) });
        else samples.push({ at: (p.min + p.T) / 2, d: p.n / Math.max(3600_000, p.T - p.min) });
      }
    }
    if (!samples.length) throw new Error('no density samples');
    samples.sort((a, b) => a.at - b.at);
    // 3) cumulative count from the oldest item, on a 500-step grid
    const steps = 500, dt = span / steps, cum = [0];
    const density = (t) => {
      if (t <= samples[0].at) return samples[0].d;
      for (let j = 1; j < samples.length; j++) {
        if (t <= samples[j].at) {
          const a = samples[j - 1], b = samples[j];
          return a.d + ((b.d - a.d) * (t - a.at)) / (b.at - a.at);
        }
      }
      return samples.at(-1).d;
    };
    for (let k = 1; k <= steps; k++) cum.push(cum[k - 1] + density(oldest + (k - 0.5) * dt) * dt);
    const olderThan = (ts) => {
      if (ts <= oldest) return 0;
      const x = Math.min(steps, (ts - oldest) / dt), k = Math.floor(x);
      return k >= steps ? cum[steps] : cum[k] + (cum[k + 1] - cum[k]) * (x - k);
    };
    return { oldest, total: cum[steps], olderThan };
  },
  async *scan() {
    let page = null;
    const seen = new Set();
    do {
      const r = await listPage(page);
      const fresh = r.items.filter((i) => !seen.has(i.key));
      fresh.forEach((i) => seen.add(i.key));
      yield fresh;
      if (!fresh.length) return;
      page = r.next;
      await new Promise((res) => setTimeout(res, 250)); // gentle on Google
    } while (page);
  },
  async download(item, signal) {
    const { blob, name, type } = await downloadOriginal(item, signal);
    return { blob, name, type, size: blob.size };
  },
  // A fresh base URL for one item (stored links can expire during long runs).
  async freshUrl(key) {
    const info = await rpc('VrseUb', [key, null, null, null, null]);
    const url = info?.[0]?.[1]?.[0];
    if (typeof url !== 'string') throw new Error('could not refresh the download link');
    return url;
  },
};

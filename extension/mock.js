import { sleep } from './engine.js';

// Demo source for trying the runner without a Google account: open
// run.html?demo=1. Fake library, simulated download and upload times, nothing
// is fetched or written. Kept in its own database so it never mixes with a real run.

const N = 4000;
const rnd = (a, b) => a + Math.random() * (b - a);
let library = null;

function makeLibrary() {
  const now = Date.now();
  return Array.from({ length: N }, (_, i) => {
    const video = i % 9 === 4;
    return {
      key: `DEMO${String(i).padStart(6, '0')}`,
      url: `demo://${i}`,
      w: 4032, h: 3024,
      taken: now - i * 3.6e6 * 20,
      video, live: !video && i % 25 === 0,
    };
  });
}

export const source = {
  demo: true,
  async session() { return { mode: 'demo data', account: 'demo@example.com' }; },
  // Same shape as the real estimate, deliberately 12% high so the live
  // self-correction during the scan is visible.
  async estimate() {
    await new Promise((r) => setTimeout(r, 1200));
    library ??= makeLibrary();
    const oldest = library.at(-1).taken, newest = library[0].taken;
    const per = (N * 1.12) / (newest - oldest);
    return { oldest, total: N * 1.12, olderThan: (ts) => Math.max(0, (ts - oldest) * per) };
  },
  async *scan() {
    library ??= makeLibrary();
    for (let i = 0; i < library.length; i += 200) {
      await new Promise((r) => setTimeout(r, 400));
      yield library.slice(i, i + 200);
    }
  },
  async download(item, signal) {
    const size = item.video ? rnd(10e6, 60e6) : rnd(0.8e6, 4.5e6);
    // about 3 MB/s per download, ~9 MB/s with 3 in parallel: what a home connection measured
    await wait((size / 3.2e6) * 1000, signal);
    if (Math.random() < 0.004) throw new Error('demo: simulated network error');
    return { blob: new Blob(['demo']), name: demoName(item), type: item.video ? 'video/mp4' : 'image/jpeg', size };
  },
  async freshUrl(key) { return `demo://${key}`; },
  simulatedUpload: (_it, _got, signal) => wait(rnd(5, 25), signal),
};

// Same worker-backed sleep as the engine, so the demo behaves like a real run
// in a background tab (a real download is network time, not a timer).
// Camera-style names, so the demo looks like a real library.
function demoName(item) {
  const d = new Date(item.taken);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  const stamp = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}_${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}${p(d.getUTCMilliseconds(), 3)}`;
  const n = Number(item.key.slice(4));
  if (item.video) return `PXL_${stamp}.mp4`;
  if (n % 11 === 0) return `Screenshot_${stamp.slice(0, 8)}-${stamp.slice(9, 15)}.png`;
  if (n % 5 === 0) return `IMG_${p(1000 + (n % 9000), 4)}.HEIC`;
  return `PXL_${stamp}.jpg`;
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    let aborted = false;
    signal?.addEventListener('abort', () => { aborted = true; reject(new DOMException('aborted', 'AbortError')); }, { once: true });
    sleep(ms).then(() => { if (!aborted) resolve(); });
  });
}

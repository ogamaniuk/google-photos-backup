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
  async session() { return { mode: 'demo data' }; },
  async *scan() {
    library ??= makeLibrary();
    for (let i = 0; i < library.length; i += 500) {
      await new Promise((r) => setTimeout(r, 350));
      yield library.slice(i, i + 500);
    }
  },
  async download(item, signal) {
    const size = item.video ? rnd(10e6, 60e6) : rnd(0.8e6, 4.5e6);
    // pretend ~9 MB/s across the connection
    await wait((size / 9e6) * 1000 * 0.35, signal);
    if (Math.random() < 0.004) throw new Error('demo: simulated network error');
    return { blob: new Blob(['demo']), name: `${item.key}.jpg`, type: item.video ? 'video/mp4' : 'image/jpeg', size };
  },
  async freshUrl(key) { return `demo://${key}`; },
  simulatedUpload: (_it, _got, signal) => wait(rnd(5, 25), signal),
};

// Same worker-backed sleep as the engine, so the demo behaves like a real run
// in a background tab (a real download is network time, not a timer).
function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    let aborted = false;
    signal?.addEventListener('abort', () => { aborted = true; reject(new DOMException('aborted', 'AbortError')); }, { once: true });
    sleep(ms).then(() => { if (!aborted) resolve(); });
  });
}

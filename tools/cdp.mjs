// Tiny Chrome DevTools Protocol client (Node 22+, no deps).
//   node tools/cdp.mjs targets
//   node tools/cdp.mjs eval <url-substring> <expression | @file.js>
//   node tools/cdp.mjs open <url>
import fs from 'node:fs';

const PORT = process.env.CDP_PORT || 9333;
const base = `http://127.0.0.1:${PORT}`;
const [cmd, a, b] = process.argv.slice(2);

const targets = async () => (await fetch(`${base}/json/list`)).json();

function session(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  const ready = new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  return {
    ready,
    send: (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }),
    close: () => ws.close(),
  };
}

if (cmd === 'targets') {
  for (const t of await targets()) console.log(t.type.padEnd(16), t.id, t.url);
} else if (cmd === 'open') {
  const r = await fetch(`${base}/json/new?${encodeURIComponent(a)}`, { method: 'PUT' });
  console.log(await r.text());
} else if (cmd === 'eval') {
  const t = (await targets()).find((t) => t.url.includes(a) && t.webSocketDebuggerUrl);
  if (!t) { console.error('no target matching', a); process.exit(2); }
  const expr = b.startsWith('@') ? fs.readFileSync(b.slice(1), 'utf8') : b;
  const s = session(t.webSocketDebuggerUrl);
  await s.ready;
  const r = await s.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 3_600_000 });
  s.close();
  if (r.result?.exceptionDetails) { console.error(JSON.stringify(r.result.exceptionDetails, null, 2)); process.exit(1); }
  const v = r.result?.result?.value;
  console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 2));
} else if (cmd === 'shot') {
  // node tools/cdp.mjs shot <url-substring> <out.png> [width] [height]
  const [out, w, h] = process.argv.slice(4);
  const t = (await targets()).find((t) => t.url.includes(a) && t.webSocketDebuggerUrl);
  const s = session(t.webSocketDebuggerUrl);
  await s.ready;
  if (w) await s.send('Emulation.setDeviceMetricsOverride', { width: +w, height: +(h || 900), deviceScaleFactor: 1, mobile: +w < 600 });
  await new Promise((r) => setTimeout(r, 600));
  const exact = process.env.EXACT === '1'; // EXACT=1: exactly the viewport (store screenshots)
  const r = await s.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !exact });
  if (w) await s.send('Emulation.clearDeviceMetricsOverride');
  s.close();
  fs.writeFileSync(out, Buffer.from(r.result.data, 'base64'));
  console.log('saved', out);
} else {
  console.error('usage: targets | open <url> | eval <url-substring> <expr|@file> | shot <url-substring> <out.png> [w] [h]');
}

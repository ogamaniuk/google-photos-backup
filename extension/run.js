import { Engine, PRESETS } from './engine.js';
import * as store from './store.js';
import { parseKeyText } from './keyparse.js';
import { TIERS, tierOf } from './destinations.js';

// ?demo=1 runs against a fake library so the dashboard can be tried without Google.
const demo = new URLSearchParams(location.search).has('demo');
const $ = (id) => document.getElementById(id);

const { source } = demo ? await import('./mock.js') : await import('./gphotos.js');
if (demo) store.useDatabase('gbackup-demo');
const engine = new Engine(source, { settingsKey: demo ? 'settings-demo' : 'settings' });
globalThis.engine = engine; // for DevTools

// ---------- formatting ----------

const nf = new Intl.NumberFormat();
function fmtBytes(b) {
  if (!b) return '0 MB';
  if (b >= 1e12) return `${(b / 1e12).toFixed(2)} TB`;
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  return `${(b / 1e6).toFixed(b >= 1e8 ? 0 : 1)} MB`;
}
function fmtDuration(secs) {
  if (secs == null || !Number.isFinite(secs)) return '–';
  secs = Math.max(0, Math.round(secs));
  const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} m`;
  if (m) return `${m} m ${String(s).padStart(2, '0')} s`;
  return `${s} s`;
}
function fmtClock(ms) {
  const d = new Date(ms), now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const opts = sameDay ? { hour: 'numeric', minute: '2-digit' } : { weekday: 'short', hour: 'numeric', minute: '2-digit' };
  return d.toLocaleString(undefined, opts);
}
const PHASE_LABEL = { idle: 'Ready', scanning: 'Scanning library', running: 'Backing up', paused: 'Paused', done: 'Complete' };

// ---------- render ----------

function render() {
  const c = engine.counts();
  const r = engine.rate();
  const eta = engine.eta(c, r);
  const p = engine.phase;
  const pct = c.total ? (c.done / c.total) * 100 : 0;

  document.body.classList.toggle('running', p === 'running' || p === 'scanning');
  $('phase').textContent = PHASE_LABEL[p];
  $('phase').dataset.phase = p;
  $('note').textContent = engine.note || '';

  const sp = p === 'scanning' ? engine.scanProgress() : null;
  if (sp) {
    renderScan(sp);
  } else {
  $('pct').textContent = c.total ? `${pct < 10 && pct > 0 ? pct.toFixed(1) : Math.floor(pct)}%` : '0%';
  $('pctSub').textContent = c.total
    ? `${nf.format(c.done)} of ${nf.format(c.total)} items`
    : (p === 'scanning' ? 'reading your library…' : 'nothing scanned yet');
  $('bar').style.width = `${pct}%`;
  $('barWrap').setAttribute('aria-valuenow', pct.toFixed(1));
  $('bytesLine').textContent = c.total
    ? `${fmtBytes(c.bytes)} of ~${fmtBytes(eta.totalBytes)}${c.skipped ? ` · ${nf.format(c.skipped)} videos skipped` : ''}`
    : ' ';

  // speed
  if (r) {
    $('speed').textContent = `${(r.bytesPerSec / 1e6).toFixed(1)} MB/s`;
    $('speedSub').textContent = `${(r.itemsPerSec * 60).toFixed(0)} items/min`;
  } else {
    $('speed').textContent = '–';
    $('speedSub').textContent = p === 'running' ? 'measuring…' : 'not running';
  }

  // ETA
  if (p === 'done') { $('eta').textContent = 'Done'; $('etaSub').textContent = ' '; }
  else if (eta.secs != null && c.pending) {
    $('eta').textContent = fmtDuration(eta.secs);
    $('etaSub').textContent = p === 'running'
      ? `done ~${fmtClock(Date.now() + eta.secs * 1000)}${eta.basis === 'cap' ? ' (hourly limit)' : ''}`
      : (eta.basis === 'cap' ? 'hourly limit' : 'at average speed');
  } else {
    $('eta').textContent = '–';
    $('etaSub').textContent = p === 'running' ? 'measuring…' : ' ';
  }

  const active = engine.activeMs();
  $('elapsed').textContent = active ? fmtDuration(active / 1000) : '–';
  $('elapsedSub').textContent = engine.meta.scannedAt ? `scanned ${fmtClock(engine.meta.scannedAt)}` : ' ';
  }
  $('failed').textContent = nf.format(c.failed);
  $('failedSub').textContent = c.retrying ? `${nf.format(c.retrying)} waiting to retry` : 'after 3 tries';
  $('failedSub').style.color = c.retrying ? 'var(--warn)' : '';
  $('failed').style.color = c.failed ? 'var(--err)' : '';

  for (const k of ['photos', 'videos']) {
    const kc = c[k];
    $(`${k}Num`).textContent = kc.total ? `${nf.format(kc.done)} / ${nf.format(kc.total)}` : (k === 'videos' && !engine.settings.includeVideos ? 'skipped' : '–');
    $(`${k}Bar`).style.width = kc.total ? `${(kc.done / kc.total) * 100}%` : '0';
    $(`${k}Sub`).textContent = kc.done ? `${fmtBytes(kc.bytes)} · avg ${fmtBytes(kc.bytes / kc.done)}` : ' ';
  }

  // buttons
  const busy = p === 'running' || p === 'scanning';
  const started = engine.items.size > 0;
  $('btnStart').hidden = started;
  $('btnStart').disabled = busy;
  $('btnPause').hidden = !busy;
  $('btnPause').textContent = p === 'scanning' ? 'Stop scan' : 'Pause';
  $('btnResume').hidden = !started || busy || p === 'done';
  $('btnRescan').disabled = busy;
  $('btnRetry').hidden = !c.failed;
  $('btnRetry').textContent = `Retry failed (${nf.format(c.failed)})`;
  $('btnRetry').disabled = busy;
  $('btnReset').disabled = busy;

  renderAccount();
  const shownPct = sp ? sp.pct || 0 : pct;
  document.title = busy ? `${sp ? 'Scanning ' : ''}${Math.floor(shownPct)}% · Photos Backup` : 'Photos Backup';
}

// While scanning, the main card shows the scan itself: found vs. estimated
// total, listing speed, and time left for the scan.
function renderScan(sp) {
  const est = sp.total != null;
  $('phase').textContent = sp.stage === 'estimating' ? 'Estimating library size' : sp.stage === 'connecting' ? 'Connecting' : 'Scanning library';
  $('pct').textContent = est ? `${sp.pct < 10 ? sp.pct.toFixed(1) : Math.floor(sp.pct)}%` : '…';
  $('pctSub').textContent = sp.stage === 'listing'
    ? `${nf.format(sp.found)} of ~${est ? nf.format(Math.round(sp.total / 100) * 100) : '?'} items found`
    : 'finding the oldest photo and sampling the library…';
  $('bar').style.width = `${est ? sp.pct : 0}%`;
  $('barWrap').setAttribute('aria-valuenow', (sp.pct || 0).toFixed(1));
  $('bytesLine').textContent = sp.oldestSeen ? `back to ${new Date(sp.oldestSeen).toLocaleDateString(undefined, { year: 'numeric', month: 'short' })}` : ' ';
  $('speed').textContent = sp.rate ? `${nf.format(Math.round(sp.rate))}/s` : '–';
  $('speedSub').textContent = sp.rate ? 'items listed per second' : 'measuring…';
  $('eta').textContent = sp.etaSecs != null ? fmtDuration(sp.etaSecs) : '–';
  $('etaSub').textContent = sp.etaSecs != null ? `scan done ~${fmtClock(Date.now() + sp.etaSecs * 1000)}` : 'measuring…';
  $('elapsed').textContent = fmtDuration(sp.elapsed);
  $('elapsedSub').textContent = 'scanning';
}

// ---------- destination: where the files are ----------

let destInfo = null; // { title, path, files, bytes, free?, layout, consoleUrl? }
let destError = null;

async function refreshDest() {
  if (demo) { renderDest(); return; }
  const d = engine.dest;
  if (!d) { destInfo = null; destError = null; renderDest(); return; }
  try {
    destInfo = await d.info(AbortSignal.timeout(60_000)); destError = null;
  } catch (e) {
    destInfo = null; destError = e.message;
  }
  renderDest();
}

function renderDest() {
  const box = $('destBox');
  const kind = engine.settings.destination.kind;
  $('btnOpen').textContent = { s3: 'Open in AWS', azure: 'Open Azure portal', r2: 'Open in Cloudflare' }[kind] || 'Open folder';
  if (demo) {
    $('destPath').textContent = 'Demo mode: nothing is saved';
    $('destSub').className = 'hint';
    $('destSub').textContent = 'In a real run this shows where your photos are copied to.';
    $('btnOpen').disabled = $('btnCopy').disabled = true;
    return;
  }
  if (!engine.dest) {
    box.classList.add('down');
    const names = { s3: 'AWS S3', azure: 'Azure', r2: 'Cloudflare R2', local: 'this PC' };
    $('destPath').textContent = kind ? `${names[kind]}: not set up yet` : 'Not chosen yet';
    $('destSub').className = 'hint low';
    $('destSub').textContent = kind
      ? `Fill in the ${names[kind]} details in "Back up to", then press Test connection.`
      : 'Choose AWS S3, Azure, Cloudflare R2 or this PC in "Back up to".';
    $('btnOpen').disabled = $('btnCopy').disabled = true;
    return;
  }
  box.classList.toggle('down', !destInfo);
  $('btnOpen').disabled = $('btnCopy').disabled = !destInfo;
  if (!destInfo) {
    $('destPath').textContent = engine.dest.label();
    $('destSub').className = 'hint low';
    $('destSub').textContent = kind === 'local'
      ? `Can't reach the receiver (${destError || 'not checked yet'}). Start it with: node receiver/server.mjs`
      : `Can't read the destination: ${destError || 'not checked yet'}`;
    return;
  }
  $('destPath').textContent = destInfo.path;
  const c = engine.counts();
  const left = engine.eta(c).remainingBytes;
  const parts = [`${nf.format(destInfo.files)} files, ${fmtBytes(destInfo.bytes)} there`, destInfo.layout];
  let low = false;
  if (destInfo.free != null) {
    parts.push(`${fmtBytes(destInfo.free)} free on this drive`);
    if (left && destInfo.free < left * 1.05) { low = true; parts.push(`about ${fmtBytes(left)} still to copy: not enough space`); }
  }
  $('destSub').className = low ? 'hint low' : 'hint';
  $('destSub').textContent = parts.filter(Boolean).join(' · ');
}

$('btnOpen').onclick = () => {
  if (!destInfo) return;
  if (destInfo.consoleUrl) window.open(destInfo.consoleUrl, '_blank', 'noopener');
  else engine.dest?.open(null);
};
$('btnCopy').onclick = async () => {
  if (!destInfo) return;
  try { await navigator.clipboard.writeText(destInfo.path); $('btnCopy').textContent = 'Copied'; }
  catch { $('btnCopy').textContent = 'Copy failed'; }
  setTimeout(() => { $('btnCopy').textContent = 'Copy path'; }, 1500);
};

// ---------- "Back up to" card ----------

const s3Policy = (bucket) => JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Action: ['s3:ListBucket', 's3:GetBucketLocation'], Resource: `arn:aws:s3:::${bucket}` },
    { Effect: 'Allow', Action: ['s3:PutObject', 's3:GetObject'], Resource: `arn:aws:s3:::${bucket}/*` },
  ],
}, null, 2);

function renderDestForm() {
  const d = engine.settings.destination;
  for (const b of document.querySelectorAll('#destKinds button')) b.setAttribute('aria-checked', String(b.dataset.kind === d.kind));
  for (const f of document.querySelectorAll('.dest-form')) f.hidden = f.dataset.form !== d.kind;
  $('destCard').classList.toggle('unset', !d.kind && !demo);
  $('destPick').hidden = !!d.kind;
  $('testRow').hidden = !d.kind;
  const verified = !!engine.dest && engine.settings.verifiedDest === destId();
  $('destOk').hidden = !verified;
  $('destOwn').hidden = verified;
  $('keysNote').hidden = !['s3', 'azure', 'r2'].includes(d.kind);
  const set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v ?? ''; };
  set('s3Bucket', d.s3.bucket); set('s3Key', d.s3.accessKeyId); set('s3Secret', d.s3.secretAccessKey);
  set('s3Region', d.s3.region); set('s3Prefix', d.s3.prefix);
  set('azSas', d.azure.sasUrl); set('azPrefix', d.azure.prefix);
  set('r2Endpoint', d.r2.endpoint); set('r2Bucket', d.r2.bucket); set('r2Key', d.r2.accessKeyId);
  set('r2Secret', d.r2.secretAccessKey); set('r2Prefix', d.r2.prefix);
  set('localUrl', d.local.url);
  for (const [id, kind, field] of TIER_FIELDS) {
    $(id).value = d[kind][field] ?? '';
    renderTierHint(id, kind, d[kind][field]);
  }
  $('s3Policy').textContent = s3Policy(d.s3.bucket.trim() || 'YOUR-BUCKET-NAME');
  // First time on a kind with nothing filled in: open its guide.
  if (d.kind === 's3' && !d.s3.accessKeyId && !guideOpened.s3) { $('guideS3').open = true; guideOpened.s3 = true; }
  if (d.kind === 'azure' && !d.azure.sasUrl && !guideOpened.azure) { $('guideAzure').open = true; guideOpened.azure = true; }
  if (d.kind === 'r2' && !d.r2.accessKeyId && !guideOpened.r2) { $('guideR2').open = true; guideOpened.r2 = true; }
  const lock = engine.phase === 'running' || engine.phase === 'scanning';
  for (const el of document.querySelectorAll('#destCard input, #destCard select, #destCard button:not(#copyPolicy)')) el.disabled = lock;
}
const guideOpened = {};

// ---------- storage class / access tier ----------

const TIER_FIELDS = [['s3Class', 's3', 'storageClass'], ['azClass', 'azure', 'tier'], ['r2Class', 'r2', 'storageClass']];
const money = (x) => (x >= 100 ? `$${Math.round(x).toLocaleString()}` : x >= 1 ? `$${x.toFixed(2)}` : x >= 0.01 ? `$${x.toFixed(2)}` : 'under $0.01');
for (const [id, kind] of TIER_FIELDS) {
  $(id).innerHTML = TIERS[kind].map((t) => `<option value="${t.id}">${t.name}${t.perTB ? ` · $${t.perTB}/TB a month` : ''}</option>`).join('');
}

// One plain line under the picker: what it costs for this library, how fast
// files come back, and the catch (minimum days, restore wait).
function renderTierHint(id, kind, value) {
  const t = tierOf(kind, value);
  const el = $(`${id}Hint`);
  if (!t.perTB) { el.className = 'tier-hint'; el.textContent = t.note ? `Uses ${t.note}.` : ''; return; }
  const c = engine.counts();
  const bytes = c.total ? c.bytes + (engine.eta(c).remainingBytes || 0) : 0;
  const parts = [];
  if (bytes > 0) {
    const month = (bytes / 1e12) * t.perTB;
    const once = t.put ? (c.total / 1000) * t.put : 0;
    parts.push(`Your library (about ${fmtBytes(bytes)}): about ${money(month)} a month${once >= 0.01 ? `, plus about ${money(once)} once for the uploads` : ''}.`);
  }
  parts.push(`Getting files back: ${t.access}.`);
  if (t.minDays) parts.push(`Each file is billed for at least ${t.minDays} days.`);
  if (t.note) parts.push(`${t.note[0].toUpperCase()}${t.note.slice(1)}.`);
  if (t.archive) parts.push('Best as a just-in-case copy: you can\'t open these files until they are restored.');
  el.className = `tier-hint${t.archive ? ' archive' : ''}`;
  el.textContent = parts.join(' ');
}
for (const [id, kind, field] of TIER_FIELDS) {
  $(id).onchange = (e) => {
    saveDest(kind, { [field]: e.target.value });
    renderTierHint(id, kind, e.target.value);
    const t = tierOf(kind, e.target.value);
    engine.addLog(`New files will go to ${{ s3: 'AWS', azure: 'Azure', r2: 'R2' }[kind]} as ${t.name}${t.id ? '' : ' tier'}. Files already copied keep their class.`);
  };
}

const saveDest = (kind, patch) => {
  const cur = engine.settings.destination;
  engine.setSettings({ destination: { [kind]: { ...cur[kind], ...patch } } });
  setTimeout(refreshDest, 50);
};
for (const b of document.querySelectorAll('#destKinds button')) {
  b.onclick = () => {
    engine.setSettings({ destination: { kind: b.dataset.kind } });
    $('testResult').textContent = ''; $('testResult').className = 'test-result';
    setTimeout(refreshDest, 50);
  };
}
const bind = (id, kind, field) => {
  $(id).onchange = (e) => {
    if ((engine.settings.destination[kind][field] ?? '') === e.target.value.trim()) return;
    saveDest(kind, { [field]: e.target.value.trim() });
    $('testResult').textContent = ''; $('testResult').className = 'test-result';
  };
};
bind('s3Bucket', 's3', 'bucket'); bind('s3Key', 's3', 'accessKeyId'); bind('s3Secret', 's3', 'secretAccessKey');
bind('s3Region', 's3', 'region'); bind('s3Prefix', 's3', 'prefix');
bind('azSas', 'azure', 'sasUrl'); bind('azPrefix', 'azure', 'prefix');
bind('r2Endpoint', 'r2', 'endpoint'); bind('r2Bucket', 'r2', 'bucket'); bind('r2Key', 'r2', 'accessKeyId');
bind('r2Secret', 'r2', 'secretAccessKey'); bind('r2Prefix', 'r2', 'prefix');
bind('localUrl', 'local', 'url');
$('s3Bucket').oninput = (e) => { $('s3Policy').textContent = s3Policy(e.target.value.trim() || 'YOUR-BUCKET-NAME'); };

$('copyPolicy').onclick = async () => {
  try { await navigator.clipboard.writeText($('s3Policy').textContent); $('copyPolicy').textContent = 'Copied'; }
  catch { $('copyPolicy').textContent = 'Copy failed'; }
  setTimeout(() => { $('copyPolicy').textContent = 'Copy policy'; }, 1500);
};

// ---------- paste / drop a key ----------

const dropMsg = (cls, text) => {
  $('dropResult').className = `drop-result ${cls}`; $('dropResult').textContent = text;
  $('dropBox').classList.toggle('good', cls === 'ok');
  $('dropBox').classList.toggle('bad', cls === 'err');
};

async function useKeyText(text) {
  const k = parseKeyText(text);
  if (!k) { dropMsg('err', 'That doesn\'t look like an Azure SAS URL, an AWS access key or an R2 API token. See "Where do I find these?" below.'); return; }
  if (k.error) { engine.setSettings({ destination: { kind: k.kind } }); dropMsg('err', k.error); return; }
  if (k.kind === 'azure') {
    await engine.setSettings({ destination: { kind: 'azure', azure: { ...engine.settings.destination.azure, sasUrl: k.sasUrl } } });
  } else if (k.kind === 'r2') {
    const patch = {};
    for (const f of ['endpoint', 'bucket', 'accessKeyId', 'secretAccessKey']) if (k[f]) patch[f] = k[f];
    await engine.setSettings({ destination: { kind: 'r2', r2: { ...engine.settings.destination.r2, ...patch } } });
  } else {
    const cur = engine.settings.destination.s3;
    const patch = {};
    if (k.accessKeyId) patch.accessKeyId = k.accessKeyId;
    if (k.secretAccessKey) patch.secretAccessKey = k.secretAccessKey;
    if (k.bucket) patch.bucket = k.bucket;
    await engine.setSettings({ destination: { kind: 's3', s3: { ...cur, ...patch } } });
  }
  $('pasteKey').value = '';
  renderDestForm();
  const s3 = engine.settings.destination.s3;
  if (k.kind === 'r2') {
    const r2 = engine.settings.destination.r2;
    const missing = [!r2.accessKeyId && 'the Access Key ID', !r2.secretAccessKey && 'the Secret Access Key', !r2.endpoint && 'the endpoint (https://….r2.cloudflarestorage.com)'].filter(Boolean);
    if (missing.length) { dropMsg('todo', `Got part of your R2 key. Still needed: ${missing.join(', ')}. Paste ${missing.length > 1 ? 'them' : 'it'} here or into the field below.`); return; }
    if (!r2.bucket) { dropMsg('todo', 'Got your R2 key. Now type your bucket name below.'); $('r2Bucket').focus(); return; }
  }
  if (k.kind === 's3' && !s3.secretAccessKey) { dropMsg('todo', 'Got the access key ID. Now paste the secret access key too (or drop the .csv).'); return; }
  if (k.kind === 's3' && !s3.accessKeyId) { dropMsg('todo', 'Got the secret. Now paste the access key ID too (or drop the .csv).'); return; }
  if (k.kind === 's3' && !s3.bucket) {
    dropMsg('todo', `Got your AWS key${k.fromCsv ? ' from the .csv' : ''}. Now type your bucket name below.`);
    $('s3Bucket').focus();
    return;
  }
  dropMsg('', `Got your ${{ azure: 'Azure SAS URL', r2: 'R2 key' }[k.kind] || 'AWS key'}. Testing…`);
  await runTest();
  const ok = $('testResult').classList.contains('ok');
  dropMsg(ok ? 'ok' : 'err', ok ? '✓ Connected. You can press Start backup.' : 'Saved, but the test failed: see the message below.');
}

$('pasteKey').addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text');
  if (text) { e.preventDefault(); useKeyText(text); }
});
$('pasteKey').addEventListener('change', (e) => { if (e.target.value.trim()) useKeyText(e.target.value); });
const readFile = (f) => f.text().then(useKeyText).catch((err) => dropMsg('err', `Couldn't read that file (${err.message}).`));
$('pickFile').onclick = () => $('keyFile').click();
$('keyFile').onchange = (e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = ''; };
for (const ev of ['dragenter', 'dragover']) $('dropBox').addEventListener(ev, (e) => { e.preventDefault(); $('dropBox').classList.add('over'); });
for (const ev of ['dragleave', 'drop']) $('dropBox').addEventListener(ev, () => $('dropBox').classList.remove('over'));
$('dropBox').addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer?.files?.[0];
  if (f) readFile(f);
  else { const t = e.dataTransfer?.getData('text'); if (t) useKeyText(t); }
});
// Bucket typed after dropping the AWS key: test right away.
$('s3Bucket').addEventListener('change', () => {
  const s3 = engine.settings.destination.s3;
  if (!testing && engine.settings.destination.kind === 's3' && s3.accessKeyId && s3.secretAccessKey && $('s3Bucket').value.trim()) setTimeout(() => $('btnTest').click(), 50);
});

// Bucket typed after pasting the R2 key: test right away.
$('r2Bucket').addEventListener('change', () => {
  const r2 = engine.settings.destination.r2;
  if (!testing && engine.settings.destination.kind === 'r2' && r2.accessKeyId && r2.secretAccessKey && r2.endpoint && $('r2Bucket').value.trim()) setTimeout(() => $('btnTest').click(), 50);
});

const destId = () => (engine.dest ? `${engine.settings.destination.kind}:${engine.dest.label()}` : null);

async function runTest() { return $('btnTest').onclick(); }

let testing = false;
$('btnTest').onclick = async () => {
  if (testing) return;
  testing = true;
  try { await testDestination(); } finally { testing = false; }
};
async function testDestination() {
  // Save whatever is typed before testing.
  for (const id of ['s3Bucket', 's3Key', 's3Secret', 's3Region', 's3Prefix', 'azSas', 'azPrefix', 'r2Endpoint', 'r2Bucket', 'r2Key', 'r2Secret', 'r2Prefix', 'localUrl']) $(id).dispatchEvent(new Event('change'));
  const out = $('testResult');
  const d = engine.dest;
  if (!d) { out.className = 'test-result err'; out.textContent = 'Fill in the fields above first.'; return; }
  out.className = 'test-result'; out.textContent = 'Testing…';
  $('btnTest').disabled = true;
  try {
    const r = await d.test(AbortSignal.timeout(30_000));
    out.className = 'test-result ok'; out.textContent = `✓ ${r.message}`;
    if (r.region && !engine.settings.destination.s3.region) saveDest('s3', { region: r.region });
    await engine.setSettings({ verifiedDest: destId() });
    if ($('dropResult').textContent) dropMsg('ok', '✓ Connected. You can press Start backup.');
    engine.addLog(`Destination test passed: ${r.message}`);
    refreshDest();
  } catch (e) {
    out.className = 'test-result err'; out.textContent = `✗ ${e.message}`;
    if ($('dropResult').textContent) dropMsg('err', 'Saved, but the connection test failed: see the reason below.');
  } finally {
    $('btnTest').disabled = demo;
  }
};

// "will retry" lines from before the latest run start are history: the item
// was put back in the queue. Keep real failures and anything from this run.
function pruneStaleRetryLines() {
  const lastStart = engine.log.findIndex((l) => /^Backing up /.test(l.text));
  if (lastStart < 0) return;
  const before = engine.log.length;
  engine.log = engine.log.filter((l, i) => i <= lastStart || !/ will retry: /.test(l.text));
  if (engine.log.length !== before) engine.saveMeta();
}

let sessionState = null; // {account, mode} | {error}
function renderAccount() {
  const pill = $('session');
  if (demo) { pill.className = 'pill demo'; pill.textContent = 'demo@example.com · demo data'; return; }
  const owner = engine.meta.account;
  if (sessionState?.error) {
    pill.className = 'pill err'; pill.textContent = 'Not signed in'; pill.title = sessionState.error;
  } else if (sessionState?.account && owner && owner !== sessionState.account) {
    pill.className = 'pill err'; pill.textContent = `${sessionState.account} (backup is for ${owner})`;
    pill.title = 'Signed in to Google Photos with a different account than this backup belongs to.';
  } else if (sessionState) {
    pill.className = 'pill ok'; pill.textContent = sessionState.account || 'Signed in';
    pill.title = `Session via ${sessionState.mode}`;
  } else if (owner) {
    pill.className = 'pill'; pill.textContent = owner;
  }
}

function renderSettings() {
  const s = engine.settings;
  const preset = Object.entries(PRESETS).find(([, v]) => v.parallel === s.parallel && v.delayMs === s.delayMs && v.maxPerHour === s.maxPerHour)?.[0] || 'custom';
  for (const b of document.querySelectorAll('#presets button')) b.setAttribute('aria-checked', String(b.dataset.preset === preset));
  $('presetHint').textContent = {
    gentle: '1 at a time, 1.5 s pauses, max 1,500/h. Least unusual-looking to Google.',
    normal: '3 at a time. About 9 MB/s on a home connection.',
    fast: '6 at a time, no pauses. For short bursts.',
    custom: 'Your own mix of the settings below.',
  }[preset];
  $('parallel').value = s.parallel; $('parallelOut').textContent = s.parallel;
  $('delay').value = s.delayMs; $('delayOut').textContent = s.delayMs >= 1000 ? `${(s.delayMs / 1000).toFixed(1)} s` : `${s.delayMs} ms`;
  if (document.activeElement !== $('maxPerHour')) $('maxPerHour').value = s.maxPerHour;
  $('includeVideos').checked = s.includeVideos;
  renderDestForm();
}

// "C:\…\backup\2026-11\Wifblv73NI_PXL_1.mp4" -> "2026-11/PXL_1.mp4"
function shortLoc(loc) {
  const parts = loc.split(/[\\/]/).filter(Boolean);
  const name = (parts.at(-1) || loc).replace(/^[A-Za-z0-9_-]{10}_/, '');
  const dir = parts.at(-2);
  return dir && /^\d{4}-\d{2}$|^unknown$/.test(dir) ? `${dir}/${name}` : name;
}

function renderLog() {
  const ol = $('log');
  if (!engine.log.length) { ol.innerHTML = '<li class="empty">Nothing yet.</li>'; return; }
  ol.replaceChildren(...engine.log.slice(0, 120).map((e) => {
    const li = document.createElement('li');
    li.className = e.level + (/^Backing up |^Scanning library/.test(e.text) ? ' run-start' : '');
    const t = document.createElement('time');
    t.textContent = new Date(e.t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    const s = document.createElement('span');
    if (e.level === 'saved' && e.loc) {
      // One short line per saved file: "Saved 2026-11/PXL_….jpg", clickable,
      // full path on hover.
      s.append('Saved ');
      const a = document.createElement('button');
      a.type = 'button';
      a.className = 'loc' + (e.open ? '' : ' plain');
      a.textContent = shortLoc(e.loc);
      a.title = e.loc + (e.open ? (e.open.kind === 'local' ? ' (click to show it in its folder)' : ' (click to open it in the console)') : '');
      if (e.open) a.onclick = () => (e.open.kind === 'url' ? window.open(e.open.url, '_blank', 'noopener') : engine.dest?.open(e.open));
      s.append(a);
    } else {
      s.textContent = e.text;
    }
    li.append(t, s);
    return li;
  }));
}

// ---------- wiring ----------

let frame = 0;
// Animation frames don't fire in a background tab, but the tab title (which
// shows the %) should keep updating, so render directly when hidden.
const schedule = () => {
  if (document.hidden) { render(); return; }
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); });
};
engine.addEventListener('change', () => { schedule(); renderSettings(); });
engine.addEventListener('log', renderLog);
setInterval(schedule, 1000); // keeps speed, ETA and elapsed ticking

$('btnStart').onclick = () => engine.start();
$('btnPause').onclick = () => engine.pause();
$('btnResume').onclick = () => engine.resume();
$('btnRescan').onclick = () => engine.scan();
$('btnRetry').onclick = () => engine.retryFailed();
$('btnClearLog').onclick = () => engine.clearLog();
$('btnReset').onclick = () => {
  if (confirm('Forget all progress? Files already saved stay where they are, but the next run starts from zero.')) engine.reset();
};

for (const b of document.querySelectorAll('#presets button')) {
  b.onclick = () => { if (b.dataset.preset !== 'custom') engine.setSettings({ preset: b.dataset.preset }); };
}
$('parallel').oninput = (e) => engine.setSettings({ parallel: +e.target.value, preset: 'custom' });
$('delay').oninput = (e) => engine.setSettings({ delayMs: +e.target.value, preset: 'custom' });
$('maxPerHour').onchange = (e) => engine.setSettings({ maxPerHour: Math.max(0, +e.target.value || 0), preset: 'custom' });
$('includeVideos').onchange = (e) => engine.setSettings({ includeVideos: e.target.checked });

// Leaving mid-run: warn, and the engine's saved state lets Resume pick it up.
addEventListener('beforeunload', (e) => {
  if (engine.phase === 'running' || engine.phase === 'scanning') { e.preventDefault(); e.returnValue = ''; }
});

await engine.init();
pruneStaleRetryLines();
renderSettings();
renderLog();
render();
refreshDest();
setInterval(() => { if (engine.settings.destination.kind === 'local' || !destInfo) refreshDest(); else renderDest(); }, 20_000);

// ---------- tabs ----------
let timeline = null; // timeline.js, loaded on first visit to the tab
async function showTab(which) {
  const dates = which === 'dates';
  $('tabOverview').setAttribute('aria-selected', String(!dates));
  $('tabDates').setAttribute('aria-selected', String(dates));
  $('viewOverview').hidden = dates;
  $('viewDates').hidden = !dates;
  try { localStorage.setItem('tab', which); } catch { /* ignore */ }
  if (dates) await renderDates();
}
async function renderDates() {
  if ($('viewDates').hidden) return;
  try {
    timeline ??= await import('./timeline.js');
    // Same "wanted" rule as the overview, so totals match when videos are off.
    timeline.renderTimeline($('timeline'), engine.items, { wanted: (it) => engine.wanted(it) });
  } catch (e) {
    $('timeline').textContent = `This view isn't available yet (${e.message}).`;
  }
}
$('tabOverview').onclick = () => showTab('overview');
$('tabDates').onclick = () => showTab('dates');
setInterval(renderDates, 2000);
try { if (localStorage.getItem('tab') === 'dates') showTab('dates'); } catch { /* ignore */ }

if (!demo) {
  source.session().then(
    (s) => { sessionState = { account: s.account, mode: s.mode }; renderAccount(); },
    (e) => { sessionState = { error: e.message }; renderAccount(); },
  );
}

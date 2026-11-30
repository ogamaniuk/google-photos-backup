import { Engine, PRESETS } from './engine.js';
import * as store from './store.js';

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
  $('phase').textContent = p === 'scanning' && engine.scanFound ? `Scanning library · ${nf.format(engine.scanFound)} found` : PHASE_LABEL[p];
  $('phase').dataset.phase = p;
  $('note').textContent = engine.note || '';

  $('pct').textContent = c.total ? `${pct < 10 && pct > 0 ? pct.toFixed(1) : Math.floor(pct)}%` : '0%';
  $('pctSub').textContent = c.total
    ? `${nf.format(c.done)} of ${nf.format(c.total)} items backed up`
    : (p === 'scanning' ? 'reading your library…' : 'nothing scanned yet');
  $('bar').style.width = `${pct}%`;
  $('barWrap').setAttribute('aria-valuenow', pct.toFixed(1));
  $('bytesLine').textContent = c.total
    ? `${fmtBytes(c.bytes)} saved of about ${fmtBytes(eta.totalBytes)}${c.skipped ? ` · ${nf.format(c.skipped)} videos skipped by settings` : ''}`
    : ' ';

  // speed
  if (r) {
    $('speed').textContent = `${(r.bytesPerSec / 1e6).toFixed(1)} MB/s`;
    $('speedSub').textContent = `${(r.itemsPerSec * 60).toFixed(0)} items a minute`;
  } else {
    $('speed').textContent = '–';
    $('speedSub').textContent = p === 'running' ? 'measuring…' : 'not running';
  }

  // ETA
  if (p === 'done') { $('eta').textContent = 'Done'; $('etaSub').textContent = ' '; }
  else if (eta.secs != null && c.pending) {
    $('eta').textContent = fmtDuration(eta.secs);
    $('etaSub').textContent = p === 'running'
      ? `finishes around ${fmtClock(Date.now() + eta.secs * 1000)}${eta.basis === 'cap' ? ' (hourly limit)' : ''}`
      : (eta.basis === 'cap' ? 'set by the hourly limit' : 'at the average speed so far');
  } else {
    $('eta').textContent = '–';
    $('etaSub').textContent = p === 'running' ? 'measuring…' : ' ';
  }

  const active = engine.activeMs();
  $('elapsed').textContent = active ? fmtDuration(active / 1000) : '–';
  $('elapsedSub').textContent = engine.meta.scannedAt ? `library scanned ${fmtClock(engine.meta.scannedAt)}` : ' ';
  $('failed').textContent = nf.format(c.failed);
  $('failed').style.color = c.failed ? 'var(--err)' : '';

  for (const k of ['photos', 'videos']) {
    const kc = c[k];
    $(`${k}Num`).textContent = kc.total ? `${nf.format(kc.done)} / ${nf.format(kc.total)}` : (k === 'videos' && !engine.settings.includeVideos ? 'skipped' : '–');
    $(`${k}Bar`).style.width = kc.total ? `${(kc.done / kc.total) * 100}%` : '0';
    $(`${k}Sub`).textContent = kc.done ? `${fmtBytes(kc.bytes)} · average ${fmtBytes(kc.bytes / kc.done)}` : ' ';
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

  // session pill
  const pill = $('session');
  if (demo) { pill.className = 'pill demo'; pill.textContent = 'Demo data, nothing is downloaded'; }

  document.title = busy ? `${Math.floor(pct)}% · Photos Backup` : 'Photos Backup';
}

function renderSettings() {
  const s = engine.settings;
  const preset = Object.entries(PRESETS).find(([, v]) => v.parallel === s.parallel && v.delayMs === s.delayMs && v.maxPerHour === s.maxPerHour)?.[0] || 'custom';
  for (const b of document.querySelectorAll('#presets button')) b.setAttribute('aria-checked', String(b.dataset.preset === preset));
  $('presetHint').textContent = {
    gentle: 'One at a time with pauses, max 1,500 an hour. Slowest, least likely to look unusual to Google.',
    normal: '3 at a time. Measured at about 9 MB/s on a home connection.',
    fast: '6 at a time, no pauses. Use for short bursts.',
    custom: 'Your own mix of the settings below.',
  }[preset];
  $('parallel').value = s.parallel; $('parallelOut').textContent = s.parallel;
  $('delay').value = s.delayMs; $('delayOut').textContent = s.delayMs >= 1000 ? `${(s.delayMs / 1000).toFixed(1)} s` : `${s.delayMs} ms`;
  if (document.activeElement !== $('maxPerHour')) $('maxPerHour').value = s.maxPerHour;
  $('includeVideos').checked = s.includeVideos;
  if (document.activeElement !== $('destination')) $('destination').value = s.destination;
  $('destination').disabled = demo;
}

function renderLog() {
  const ol = $('log');
  if (!engine.log.length) { ol.innerHTML = '<li class="empty">Nothing yet.</li>'; return; }
  ol.replaceChildren(...engine.log.slice(0, 120).map((e) => {
    const li = document.createElement('li');
    li.className = e.level;
    const t = document.createElement('time');
    t.textContent = new Date(e.t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    const s = document.createElement('span');
    s.textContent = e.text;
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
$('destination').onchange = (e) => engine.setSettings({ destination: e.target.value.trim() });

// Leaving mid-run: warn, and the engine's saved state lets Resume pick it up.
addEventListener('beforeunload', (e) => {
  if (engine.phase === 'running' || engine.phase === 'scanning') { e.preventDefault(); e.returnValue = ''; }
});

await engine.init();
renderSettings();
renderLog();
render();

if (!demo) {
  source.session().then(
    (s) => { $('session').className = 'pill ok'; $('session').textContent = `Signed in to Google Photos (${s.mode})`; },
    (e) => { $('session').className = 'pill err'; $('session').textContent = 'Not signed in'; $('session').title = e.message; },
  );
}

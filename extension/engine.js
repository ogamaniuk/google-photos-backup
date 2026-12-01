// Backup engine: scan the library into the browser's memory, then copy items
// with N parallel workers, pausable at any moment, with live speed and ETA.
import * as store from './store.js';
import { makeDestination, isConfigured, shortKey, monthDir, DEFAULT_DESTINATION } from './destinations.js';

export const PRESETS = {
  gentle: { parallel: 1, delayMs: 1500, maxPerHour: 1500 },
  normal: { parallel: 3, delayMs: 300, maxPerHour: 0 },
  fast: { parallel: 6, delayMs: 0, maxPerHour: 0 },
};
export const DEFAULT_SETTINGS = {
  preset: 'normal', ...PRESETS.normal,
  includeVideos: true,
  destination: DEFAULT_DESTINATION,
};
const clone = (o) => JSON.parse(JSON.stringify(o));

// Settings saved by older versions kept the destination as a receiver URL.
function withDestination(saved) {
  const d = saved?.destination;
  const base = clone(DEFAULT_DESTINATION);
  if (typeof d === 'string') return { ...base, kind: 'local', local: { url: d } };
  if (!d) return base;
  return { ...base, ...d, local: { ...base.local, ...d.local }, s3: { ...base.s3, ...d.s3 }, azure: { ...base.azure, ...d.azure }, r2: { ...base.r2, ...d.r2 } };
}
const MAX_ATTEMPTS = 3;
const WINDOW_MS = 90_000; // rolling window for the live speed
const GUESS = { photo: 2.5e6, video: 35e6 }; // average sizes until measured

export class Engine extends EventTarget {
  constructor(source, { settingsKey = 'settings' } = {}) {
    super();
    this.src = source;
    this.settingsKey = settingsKey;
    this.items = new Map();
    this.phase = 'idle'; // idle | scanning | running | paused | done
    this.note = '';
    this.settings = { ...DEFAULT_SETTINGS };
    this.meta = {};
    this.recent = []; // {t, bytes} completions inside WINDOW_MS
    this.log = [];
    this.inFlight = new Map(); // key -> AbortController
    this.startTimes = []; // item start times, for the per-hour cap
    this.runStartedAt = 0;
    this.activeWorkers = 0;
  }

  // ---------- lifecycle ----------

  async init() {
    const saved = await settingsStorage.get(this.settingsKey);
    this.settings = { ...DEFAULT_SETTINGS, ...(saved || {}), destination: withDestination(saved) };
    this.meta = await store.getMeta();
    this.log = this.meta.log || [];
    for (const it of await store.allItems()) {
      if (it.status === 'active') it.status = 'pending'; // was mid-copy when the page closed
      this.items.set(it.key, it);
    }
    const wasBusy = this.meta.phase === 'running' || this.meta.phase === 'scanning';
    if (!this.items.size) this.phase = 'idle';
    else if (this.counts().pending === 0 && this.meta.scanComplete) this.phase = 'done';
    else this.phase = 'paused';
    if (wasBusy) {
      this.note = 'Stopped when the page closed. Press Resume to continue.';
      this.addLog('The page was closed during a run; progress up to then is kept.');
      await this.saveMeta();
    }
    this.emit();
  }

  emit(kind = 'change') { this.dispatchEvent(new Event(kind)); }

  addLog(text, level = 'info', key, extra) {
    this.log.unshift({ t: Date.now(), text, level, ...(key ? { key } : {}), ...(extra || {}) });
    if (this.log.length > 200) this.log.length = 200;
    this.emit('log');
  }

  async saveMeta(patch = {}) {
    Object.assign(this.meta, patch, { phase: this.phase, log: this.log.slice(0, 100) });
    await store.setMeta(this.meta);
  }

  // While running, fold the running time into meta every 10 s, so a closed tab
  // or a crash loses at most 10 s of the "running for" clock.
  async checkpoint(force = false) {
    if (this.phase !== 'running' || !this.runStartedAt) return;
    const now = Date.now();
    if (!force && now - (this.lastCheckpoint || 0) < 10_000) return;
    this.lastCheckpoint = now;
    this.meta.activeMs = (this.meta.activeMs || 0) + (now - this.runStartedAt);
    this.runStartedAt = now;
    await this.saveMeta();
  }

  // The destination client for the current settings (rebuilt when they change).
  get dest() {
    const sig = JSON.stringify(this.settings.destination);
    if (this._destSig !== sig) { this._destSig = sig; this._dest = isConfigured(this.settings.destination) ? makeDestination(this.settings.destination) : null; }
    return this._dest;
  }

  async setSettings(patch) {
    if (patch.destination) patch = { ...patch, destination: withDestination({ destination: { ...this.settings.destination, ...patch.destination } }) };
    this.settings = { ...this.settings, ...patch };
    if (patch.preset && PRESETS[patch.preset]) Object.assign(this.settings, PRESETS[patch.preset]);
    await settingsStorage.set(this.settingsKey, this.settings);
    if (this.phase === 'running') this.spawnWorkers(); // more parallel takes effect now
    this.emit();
  }

  // ---------- numbers ----------

  wanted(it) { return this.settings.includeVideos || !it.video; }

  counts() {
    const c = { total: 0, done: 0, failed: 0, pending: 0, retrying: 0, skipped: 0, bytes: 0,
      photos: { total: 0, done: 0, bytes: 0 }, videos: { total: 0, done: 0, bytes: 0 },
      pendingPhotos: 0, pendingVideos: 0 };
    for (const it of this.items.values()) {
      const kind = it.video ? c.videos : c.photos;
      if (!this.wanted(it)) { c.skipped++; continue; }
      c.total++; kind.total++;
      if (it.status === 'done') { c.done++; kind.done++; kind.bytes += it.bytes || 0; c.bytes += it.bytes || 0; }
      else if (it.status === 'failed') c.failed++;
      else { c.pending++; if (it.attempts) c.retrying++; if (it.video) c.pendingVideos++; else c.pendingPhotos++; }
    }
    return c;
  }

  // Live speed from the last 90 s; falls back to the whole run so far.
  rate() {
    const now = Date.now();
    this.recent = this.recent.filter((r) => now - r.t < WINDOW_MS);
    if (this.phase !== 'running' || !this.recent.length) return null;
    const since = Math.max(this.rateStartedAt || now, now - WINDOW_MS);
    const secs = Math.max(5, (now - since) / 1000);
    const bytes = this.recent.reduce((s, r) => s + r.bytes, 0);
    return { bytesPerSec: bytes / secs, itemsPerSec: this.recent.length / secs };
  }

  // Remaining time = remaining bytes (measured average size per kind) over the
  // live byte rate, or over the average rate of all runs so far when not
  // running, and never faster than the per-hour cap allows.
  // basis: 'live' | 'average' | 'cap' | null (nothing measured yet)
  eta(c = this.counts(), r = this.rate()) {
    const avg = (k) => (c[k].done ? c[k].bytes / c[k].done : GUESS[k === 'photos' ? 'photo' : 'video']);
    const remainingBytes = c.pendingPhotos * avg('photos') + c.pendingVideos * avg('videos');
    const remainingItems = c.pendingPhotos + c.pendingVideos;
    let secs = null, basis = null;
    const active = this.activeMs();
    if (r && r.bytesPerSec > 0) { secs = remainingBytes / r.bytesPerSec; basis = 'live'; }
    else if (c.bytes && active > 5000) { secs = remainingBytes / (c.bytes / (active / 1000)); basis = 'average'; }
    if (this.settings.maxPerHour > 0 && remainingItems) {
      const capSecs = (remainingItems / this.settings.maxPerHour) * 3600;
      if (secs == null || capSecs > secs) { secs = capSecs; basis = 'cap'; }
    }
    return { secs, basis, remainingBytes, totalBytes: c.bytes + remainingBytes };
  }

  activeMs() {
    return (this.meta.activeMs || 0) + (this.phase === 'running' && this.runStartedAt ? Date.now() - this.runStartedAt : 0);
  }

  // ---------- scanning ----------

  // The backup belongs to one Google account. Refuse to mix libraries.
  checkAccount(session) {
    this.account = session.account || null;
    if (this.meta.account && this.account && this.meta.account !== this.account) {
      this.note = `This backup belongs to ${this.meta.account}, but Google Photos is signed in as ${this.account}. Switch accounts in Google Photos, or use "Forget all progress" to start over for this account.`;
      this.addLog(`Wrong account: signed in as ${this.account}, backup belongs to ${this.meta.account}.`, 'error');
      this.emit();
      return false;
    }
    if (this.account && !this.meta.account) this.meta.account = this.account;
    return true;
  }

  // Scan progress. Google gives no item count, so the total is an estimate:
  // items found so far + the source's estimate of items older than the oldest
  // one seen (it self-corrects as the scan goes). Falls back to the last scan's count.
  scanProgress() {
    const s = this.scanInfo;
    if (!s) return null;
    const secs = (Date.now() - s.listStartedAt) / 1000;
    let total = null;
    if (s.est && s.oldestSeen != null) total = s.found + s.est.olderThan(s.oldestSeen);
    else if (s.est) total = s.est.total;
    else if (this.meta.libraryCount) total = this.meta.libraryCount;
    if (total != null) total = Math.max(total, s.found);
    const rate = s.found && secs > 1 ? s.found / secs : null;
    return {
      stage: s.stage, found: s.found, total, rate,
      pct: total ? Math.min(99.9, (s.found / total) * 100) : null,
      etaSecs: total && rate ? (total - s.found) / rate : null,
      oldestSeen: s.oldestSeen, elapsed: (Date.now() - s.startedAt) / 1000,
    };
  }

  async scan() {
    if (this.phase === 'running' || this.phase === 'scanning') return;
    this.phase = 'scanning'; this.note = ''; this.stopScan = false;
    this.scanInfo = { stage: 'connecting', found: 0, startedAt: Date.now(), listStartedAt: Date.now(), est: null, oldestSeen: null };
    await this.saveMeta();
    this.emit();
    const before = this.items.size;
    let found = 0;
    try {
      const session = await this.src.session();
      if (!this.checkAccount(session)) { this.phase = 'paused'; return false; }
      this.addLog(this.src.demo ? 'Using demo data.' : `Signed in to Google Photos as ${session.account || 'unknown account'}.`);
      if (this.src.estimate) {
        this.scanInfo.stage = 'estimating';
        this.emit();
        try {
          const est = await this.src.estimate();
          this.scanInfo.est = est;
          this.addLog(`Library is about ${Math.round(est.total).toLocaleString()} items, oldest from ${fmtDate(est.oldest)}.`);
        } catch (e) {
          this.addLog(`Couldn't estimate the library size (${e.message}); progress shows once a scan has finished.`);
        }
      }
      this.scanInfo.stage = 'listing';
      this.scanInfo.listStartedAt = Date.now();
      this.addLog('Scanning library…');
      for await (const page of this.src.scan()) {
        const fresh = [];
        for (const it of page) {
          found++;
          if (it.taken && (this.scanInfo.oldestSeen == null || it.taken < this.scanInfo.oldestSeen)) this.scanInfo.oldestSeen = it.taken;
          if (!this.items.has(it.key)) {
            const rec = { ...it, status: 'pending', attempts: 0 };
            this.items.set(it.key, rec);
            fresh.push(rec);
          } else {
            this.items.get(it.key).url = it.url; // links can go stale; keep the newest
          }
        }
        if (fresh.length) await store.putItems(fresh);
        this.scanInfo.found = found;
        this.emit();
        if (this.stopScan) break;
      }
      const added = this.items.size - before;
      const secs = ((Date.now() - this.scanInfo.startedAt) / 1000).toFixed(0);
      const patch = { scanComplete: !this.stopScan, scannedAt: Date.now() };
      if (!this.stopScan) patch.libraryCount = found;
      await this.saveMeta(patch);
      if (this.stopScan) this.addLog(`Scan stopped after ${found.toLocaleString()} items.`);
      else this.addLog(`Scan finished in ${secs} s: ${found.toLocaleString()} items, ${added.toLocaleString()} new.`);
      this.phase = 'paused';
      return !this.stopScan;
    } catch (e) {
      this.phase = 'paused';
      this.note = e.message;
      this.addLog(`Scan failed: ${e.message}`, 'error');
      return false;
    } finally {
      this.scanInfo = null;
      await this.saveMeta();
      this.emit();
    }
  }

  // ---------- running ----------

  // The destination is the source of truth for what is backed up: items it
  // already holds are marked done, so a fresh browser, a reinstalled extension
  // or cleared browser data doesn't download everything again.
  async reconcile() {
    if (this.src.simulatedUpload || !this.dest) return 0; // demo: nothing is stored anywhere
    let have;
    try {
      have = await this.dest.have(AbortSignal.timeout(120_000));
    } catch (e) {
      this.addLog(`Couldn't read what the destination already has (${e.message}).`, 'error');
      if (e.fatal) throw e;
      return 0;
    }
    const marked = [];
    for (const it of this.items.values()) {
      const size = have.get(shortKey(it.key));
      if (it.status !== 'done' && size != null) {
        it.status = 'done'; it.bytes = size || it.bytes || 0; it.fromDestination = true;
        delete it.error;
        marked.push(it);
      }
    }
    if (marked.length) {
      await store.putItems(marked);
      this.addLog(`${marked.length.toLocaleString()} items were already at the destination; skipping them.`);
    }
    this.meta.destinationChecked = Date.now();
    return marked.length;
  }

  // Progress belongs to one destination. When the user points the backup
  // somewhere else, keep the library scan but start copying over for the new
  // place; reconcile() then skips whatever that place already holds.
  async switchDestinationIfChanged() {
    if (this.src.simulatedUpload || !this.dest) return;
    const id = `${this.settings.destination.kind}:${this.dest.label()}`;
    // Backups from before this was tracked could only have gone to this PC.
    const anyDone = [...this.items.values()].some((it) => it.status === 'done');
    const prev = this.meta.destId ?? (anyDone ? 'local:This computer' : null);
    if (prev && prev !== id) {
      const changed = [];
      for (const it of this.items.values()) {
        if (it.status === 'done' || it.status === 'failed') {
          it.status = 'pending'; it.attempts = 0; delete it.error; delete it.doneAt; delete it.fromDestination;
          changed.push(it);
        }
      }
      if (changed.length) await store.putItems(changed);
      this.meta.activeMs = 0;
      this.addLog(`New destination (${this.dest.label()}): copying everything there; the library scan is kept.`);
    }
    this.meta.destId = id;
    await this.saveMeta();
  }

  async start() {
    if (!this.src.simulatedUpload && !this.dest) {
      this.note = 'Choose where to back up first (Settings → Back up to), then press Start.';
      this.emit();
      return;
    }
    if (!this.meta.scanComplete) { const ok = await this.scan(); if (!ok) return; }
    await this.resume();
  }

  async resume() {
    if (this.phase === 'running' || this.phase === 'scanning') return;
    try {
      const session = await this.src.session();
      if (!this.checkAccount(session)) return;
    } catch (e) {
      this.note = e.message; this.addLog(e.message, 'error'); this.emit(); return;
    }
    if (!this.src.simulatedUpload && !this.dest) {
      this.note = 'Choose where to back up first (Settings → Back up to), then press Start.';
      this.emit();
      return;
    }
    this.failStreak = 0; this.runOk = 0;
    await this.switchDestinationIfChanged();
    try { await this.reconcile(); } catch (e) {
      this.note = `Can't use the destination: ${e.message}`; this.emit(); return;
    }
    this.queue = [...this.items.values()]
      .filter((it) => it.status === 'pending' && this.wanted(it))
      .sort((a, b) => (b.taken || 0) - (a.taken || 0)); // newest first
    if (!this.queue.length) { this.phase = 'done'; await this.saveMeta(); this.emit(); return; }
    this.phase = 'running'; this.note = '';
    // Rebuild the hourly-limit window from stored finish times, so reloading
    // the page doesn't reset the limit.
    const hourAgo = Date.now() - 3600_000;
    this.startTimes = [...this.items.values()].filter((it) => it.doneAt > hourAgo).map((it) => it.doneAt).sort((a, b) => a - b);
    this.runStartedAt = Date.now();
    this.rateStartedAt = this.runStartedAt;
    this.recent = [];
    await this.saveMeta();
    this.addLog(`Backing up ${this.queue.length.toLocaleString()} items, ${this.settings.parallel} at a time.`);
    clearInterval(this.cpTimer);
    this.cpTimer = setInterval(() => this.checkpoint(), 10_000); // also while waiting on the hourly limit
    this.spawnWorkers();
    this.emit();
  }

  async pause(note = '') {
    if (this.phase === 'scanning') { this.stopScan = true; return; }
    if (this.phase !== 'running') return;
    this.phase = 'paused'; this.note = note;
    for (const ctl of this.inFlight.values()) ctl.abort();
    this.addLog(note || 'Paused.');
    await this.closeRun();
  }

  async closeRun() {
    clearInterval(this.cpTimer);
    if (this.runStartedAt) this.meta.activeMs = (this.meta.activeMs || 0) + (Date.now() - this.runStartedAt);
    this.runStartedAt = 0;
    await this.saveMeta();
    this.emit();
  }

  spawnWorkers() {
    while (this.activeWorkers < this.settings.parallel) {
      const id = this.activeWorkers++;
      this.worker(id).finally(() => {
        this.activeWorkers--;
        if (this.activeWorkers === 0 && this.phase === 'running') this.finishRun();
      });
    }
  }

  async finishRun() {
    const c = this.counts();
    this.phase = c.pending ? 'paused' : 'done';
    this.addLog(c.pending ? `Stopped with ${c.pending} items left.` : `All done: ${c.done.toLocaleString()} items backed up, ${c.failed} failed.`);
    await this.closeRun();
  }

  async waitForHourlyCap() {
    const cap = this.settings.maxPerHour;
    if (!cap) return;
    for (;;) {
      const now = Date.now();
      this.startTimes = this.startTimes.filter((t) => now - t < 3600_000);
      if (this.startTimes.length < cap || this.phase !== 'running') return;
      this.note = `Hourly limit reached (${cap}/h). Waiting…`;
      this.emit();
      await sleep(Math.min(15_000, 3600_000 - (now - this.startTimes[0]) + 50));
    }
  }

  async worker(id) {
    while (this.phase === 'running' && id < this.settings.parallel) {
      await this.waitForHourlyCap();
      if (this.phase !== 'running') return;
      const it = this.queue.shift();
      if (!it) return;
      if (it.status !== 'pending' || !this.wanted(it)) continue;
      this.startTimes.push(Date.now());
      if (this.note.startsWith('Hourly')) this.note = '';
      await this.copyOne(it);
      if (this.settings.delayMs) await sleep(this.settings.delayMs);
    }
  }

  async copyOne(it) {
    const ctl = new AbortController();
    this.inFlight.set(it.key, ctl);
    it.status = 'active';
    this.emit();
    try {
      let got;
      try {
        got = await this.src.download(it, ctl.signal);
      } catch (e) {
        if (!e.stale) throw e;
        it.url = await this.src.freshUrl(it.key); // link expired: ask for a new one, once
        got = await this.src.download(it, ctl.signal);
      }
      const saved = await this.upload(it, got, ctl.signal);
      it.status = 'done';
      it.bytes = got.size ?? got.blob.size;
      it.type = got.type;
      it.doneAt = Date.now();
      delete it.error;
      this.recent.push({ t: Date.now(), bytes: it.bytes });
      this.failStreak = 0; this.runOk++;
      this.dropResolvedErrors(it.key);
      this.dest?.noteUploaded?.(it.bytes);
      this.addLog(`Saved ${got.name}`, 'saved', null, { loc: saved?.display || null, open: saved?.open || null });
    } catch (e) {
      if (ctl.signal.aborted) {
        it.status = 'pending'; // paused mid-copy: will be redone
      } else {
        it.attempts = (it.attempts || 0) + 1;
        it.error = e.message;
        it.status = it.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending';
        if (it.status === 'pending') this.queue.push(it);
        this.failStreak = (this.failStreak || 0) + 1;
        this.addLog(`${it.video ? 'Video' : 'Photo'} from ${fmtDate(it.taken)} ${it.status === 'failed' ? 'failed' : 'will retry'}: ${e.message}`, 'error', it.key);
        if (e.session) await this.pause('Google session ended. Open photos.google.com, sign in, then Resume.');
        // Don't grind through 50k items when every copy fails: stop and say why.
        else if (this.phase === 'running' && (this.failStreak >= 25 || (this.failStreak >= 5 && !this.runOk))) {
          await this.pause(`Paused: the last ${this.failStreak} items all failed ("${e.message}"). Fix the cause, then Resume.`);
        }
      }
    } finally {
      this.inFlight.delete(it.key);
      await store.putItem(it);
      await this.checkpoint();
      this.emit();
    }
  }

  // Store one file at the destination. Network blips retry for ~15 s; wrong
  // keys, missing permissions or a full disk pause the run with the reason.
  async upload(it, got, signal) {
    if (this.src.simulatedUpload) {
      await this.src.simulatedUpload(it, got, signal);
      return { display: `demo/${monthDir(it.taken)}/${shortKey(it.key)}_${got.name}`, open: null };
    }
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.dest.put(it, got, signal);
      } catch (e) {
        if (signal.aborted) throw e;
        if (e.retry && attempt < 5) { await sleep(1000 * 2 ** Math.min(attempt, 3)); continue; }
        if (e.full) await this.pause('Paused: the backup drive is almost full. Free up space or choose a bigger drive, then Resume.');
        else if (e.fatal) await this.pause(`Paused: the destination refused the upload. ${e.message}`);
        else if (e.retry) await this.pause(`Paused: can't reach the destination (${e.message}). Check it, then Resume.`);
        throw e;
      }
    }
  }

  // An item that succeeds after earlier errors: its old error lines go away.
  dropResolvedErrors(key) {
    const n = this.log.length;
    this.log = this.log.filter((l) => l.key !== key);
    if (this.log.length !== n) this.emit('log');
  }

  // Clear the activity log. Errors that are still unresolved (items marked
  // failed) stay visible in the Failed count and "Retry failed".
  async clearLog() {
    this.log = [];
    await this.saveMeta();
    this.emit('log');
  }

  async retryFailed() {
    const failed = [...this.items.values()].filter((it) => it.status === 'failed');
    for (const it of failed) { it.status = 'pending'; it.attempts = 0; }
    await store.putItems(failed);
    this.addLog(`${failed.length} failed items queued again.`);
    if (this.phase === 'done') this.phase = 'paused';
    this.emit();
  }

  async reset() {
    await this.pause();
    await store.clearAll();
    this.items.clear(); this.meta = {}; this.log = []; this.recent = []; this.account = null;
    this.phase = 'idle'; this.note = '';
    this.emit(); this.emit('log');
  }
}

// chrome.storage when running as an extension, localStorage otherwise (preview).
const settingsStorage = {
  async get(k) {
    if (globalThis.chrome?.storage?.local) return (await chrome.storage.local.get(k))[k];
    try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
  },
  async set(k, v) {
    if (globalThis.chrome?.storage?.local) return chrome.storage.local.set({ [k]: v });
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ }
  },
};

// Sleep through a worker so background-tab timer throttling doesn't stretch
// the pauses (see timer-worker.js). Falls back to setTimeout without workers.
let timerWorker = null, timerSeq = 0;
const timerWaits = new Map();
try {
  timerWorker = new Worker(new URL('./timer-worker.js', import.meta.url));
  timerWorker.onmessage = (e) => { timerWaits.get(e.data)?.(); timerWaits.delete(e.data); };
} catch { timerWorker = null; }
export const sleep = (ms) => new Promise((r) => {
  if (!timerWorker || ms <= 0) return ms > 0 ? setTimeout(r, ms) : r();
  const id = ++timerSeq;
  timerWaits.set(id, r);
  timerWorker.postMessage({ id, ms });
});
export const fmtDate = (t) => (t ? new Date(t).toISOString().slice(0, 10) : 'unknown date');

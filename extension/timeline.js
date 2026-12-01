// Progress by date: a year x month grid of what is backed up and what is left.
//
//   import { renderTimeline, summarize } from './timeline.js';
//   renderTimeline(div, engine.items.values(), { onSelect, wanted: (it) => engine.wanted(it) });
//
// renderTimeline can be called every second while a backup runs: it counts
// everything in one pass and only touches the DOM where a number changed.
// Months and years come from `taken` in UTC, like the backup's month folders.

const DAY = 86400000;
// Per-bucket counters, kept in a Float64Array so the hot loop allocates nothing.
const TOTAL = 0, DONE = 1, FAILED = 2, ACTIVE = 3, VIDEOS = 4, BYTES = 5, SKIPPED = 6, NF = 7;
const MIN_YEAR = 1826; // the oldest photograph; anything earlier is a bad date

// Year*12 + month (0-based) of a UTC ms timestamp, without allocating a Date
// (Hinnant's days-to-civil).
function ymOf(t) {
  const z = Math.floor(t / DAY) + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const m = mp < 10 ? mp + 2 : mp - 10; // 0-based month
  return (yoe + era * 400 + (m < 2 ? 1 : 0)) * 12 + m;
}

function counts(b, extra) {
  const total = b ? b[TOTAL] : 0, done = b ? b[DONE] : 0, failed = b ? b[FAILED] : 0, active = b ? b[ACTIVE] : 0;
  return {
    ...extra, total, done, failed, active,
    pending: total - done - failed - active,
    videos: b ? b[VIDEOS] : 0, bytes: b ? b[BYTES] : 0, skipped: b ? b[SKIPPED] : 0,
  };
}

/**
 * Per-year and per-month counts, in one pass over `items`.
 * @param {Iterable<object>|Map<string, object>} items library items ({taken, video, status, bytes})
 * @param {{wanted?: (item) => boolean}} [opts] items `wanted` rejects (e.g. videos when videos are
 *   off) are counted as `skipped` and left out of total/done/failed/active/pending/videos/bytes
 * @returns {{
 *   total: Counts,
 *   years: Array<Counts & {year: number, months: Array<Counts & {year: number, month: number}>}>,
 *   unknown: Counts & {year: null, month: null},
 *   maxMonth: number,
 * }} years newest first, only years that have items; months 0-11; unknown = no usable `taken`.
 *   Counts = {total, done, failed, active, pending, videos, bytes, skipped}
 */
export function summarize(items, { wanted } = {}) {
  if (items instanceof Map) items = items.values();
  const buckets = new Map(); // year*12+month -> Float64Array(NF)
  const unknown = new Float64Array(NF);
  const maxYm = (new Date().getUTCFullYear() + 1) * 12 + 11;
  // Items mostly arrive in date order, so remember the last month's range and
  // skip the date math while the next item falls in it.
  let lo = Infinity, hi = -Infinity, cur = null;
  for (const it of items) {
    const t = it.taken;
    let b;
    if (t && t >= lo && t < hi) b = cur; // `t &&`: null >= 0 is true in JS
    else if (typeof t === 'number' && t && Number.isFinite(t)) {
      const ym = ymOf(t);
      if (ym < MIN_YEAR * 12 || ym > maxYm) b = unknown;
      else {
        b = buckets.get(ym);
        if (!b) buckets.set(ym, (b = new Float64Array(NF)));
        const y = Math.floor(ym / 12), m = ym - y * 12;
        lo = Date.UTC(y, m, 1); hi = Date.UTC(y, m + 1, 1); cur = b;
      }
    } else b = unknown;
    if (wanted && !wanted(it)) { b[SKIPPED]++; continue; }
    b[TOTAL]++;
    if (it.video) b[VIDEOS]++;
    const s = it.status;
    if (s === 'done') { b[DONE]++; b[BYTES] += it.bytes || 0; }
    else if (s === 'failed') b[FAILED]++;
    else if (s === 'active') b[ACTIVE]++;
  }

  const yearSet = new Set();
  for (const ym of buckets.keys()) yearSet.add(Math.floor(ym / 12));
  const all = new Float64Array(NF);
  let maxMonth = 0;
  const years = [...yearSet].sort((a, b) => b - a).map((year) => {
    const y = new Float64Array(NF);
    const months = [];
    for (let m = 0; m < 12; m++) {
      const b = buckets.get(year * 12 + m);
      if (b) {
        for (let i = 0; i < NF; i++) y[i] += b[i];
        if (b[TOTAL] > maxMonth) maxMonth = b[TOTAL];
      }
      months.push(counts(b, { year, month: m }));
    }
    for (let i = 0; i < NF; i++) all[i] += y[i];
    return { ...counts(y, { year }), months };
  });
  for (let i = 0; i < NF; i++) all[i] += unknown[i];
  return { total: counts(all), years, unknown: counts(unknown, { year: null, month: null }), maxMonth };
}

// ---------------------------------------------------------------- rendering

function stateOf(c) {
  if (!c.total) return 'empty';
  if (c.done + c.failed === c.total) return 'done';
  if (c.done || c.failed || c.active) return 'partial';
  return 'todo';
}

function fmtBytes(b) {
  if (!b) return '';
  if (b >= 1e12) return `${(b / 1e12).toFixed(2)} TB`;
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  return `${(b / 1e6).toFixed(b >= 1e8 ? 0 : 1)} MB`;
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const states = new WeakMap(); // container -> render state

/**
 * Render (or update in place) the progress-by-date grid into `container`.
 * @param {HTMLElement} container an empty div the timeline owns
 * @param {Iterable<object>|Map<string, object>} items library items
 * @param {{
 *   onSelect?: (cell: {year: number|null, month: number|null, total, done, failed, active, pending, videos, bytes, skipped}) => void,
 *   wanted?: (item) => boolean,
 *   locale?: string|string[],
 * }} [opts]
 * @returns the summarize() result it drew
 */
export function renderTimeline(container, items, opts = {}) {
  const sum = summarize(items, opts);
  let st = states.get(container);
  if (!st) { st = mount(container); states.set(container, st); }
  st.opts = opts;
  const locKey = String(opts.locale ?? '');
  if (st.locKey !== locKey) { setLocale(st, opts.locale); st.locKey = locKey; st.rowsKey = null; }

  const rowsKey = sum.years.map((y) => y.year).join(',') + (sum.unknown.total || sum.unknown.skipped ? ',?' : '');
  if (rowsKey !== st.rowsKey) { buildRows(st, sum); st.rowsKey = rowsKey; }

  st.empty.hidden = !!rowsKey;
  st.grid.hidden = st.legend.hidden = st.summary.hidden = !rowsKey;

  let firstActive = null;
  for (const [i, y] of sum.years.entries()) {
    const row = st.rows[i];
    updateYearHead(st, row, y);
    for (let m = 0; m < 12; m++) {
      const c = y.months[m];
      updateCell(st, row.cells[m], c, sum.maxMonth);
      if (c.active && !firstActive) firstActive = c;
    }
  }
  if (st.unknownRow) {
    updateYearHead(st, st.unknownRow, sum.unknown);
    updateUnknownCell(st, st.unknownRow.cells[0], sum.unknown);
  }
  updateSummary(st, sum, firstActive);

  // Until someone moves around the grid, Tab lands on the month being copied.
  if (!st.touched) setRoving(st, (firstActive && st.cellAt(firstActive.year, firstActive.month)) || st.rows[0]?.cells[0]);
  if (st.popFor) showPop(st, st.popFor);
  return sum;
}

function mount(container) {
  container.classList.add('tl');
  container.replaceChildren();
  const st = {
    root: container,
    summary: el('p', 'tl-summary'),
    legend: el('div', 'tl-legend'),
    grid: el('div', 'tl-grid'),
    pop: el('div', 'tl-pop'),
    empty: el('p', 'tl-empty', 'Nothing scanned yet. Once the library is scanned, this shows every month: what is backed up and what is left.'),
    rows: [], unknownRow: null, byBtn: new WeakMap(), roving: null, touched: false, popFor: null,
    cellAt(year, month) { return this.rows.find((r) => r.year === year)?.cells[month]; },
  };
  st.pop.setAttribute('role', 'tooltip');
  st.pop.id = `tl-pop-${Math.random().toString(36).slice(2, 8)}`;
  st.pop.hidden = true;
  st.popTitle = st.pop.appendChild(el('strong', 'tl-pop-title'));
  st.popText = st.pop.appendChild(el('span', 'tl-pop-text'));
  st.summaryKey = '';

  const sw = (cls) => el('span', `tl-sw ${cls}`);
  const item = (swatch, text) => { const s = el('span', 'tl-lg'); s.append(swatch, document.createTextNode(text)); return s; };
  const partial = sw('tl-sw-partial'); partial.append(el('span'));
  st.legend.append(
    item(sw('tl-sw-todo'), 'Not started'),
    item(partial, 'In progress'),
    item(sw('tl-sw-done'), 'Done'),
    item(sw('tl-sw-failed'), 'Failed'),
    item(sw('tl-sw-empty'), 'No photos'),
    el('span', 'tl-lg tl-lg-hint', 'Number = % of that month backed up'),
  );
  container.append(st.summary, st.legend, st.grid, st.empty, st.pop);

  // One set of listeners for every cell.
  const cellOf = (e) => { const b = e.target.closest?.('.tl-cell'); return b && st.byBtn.get(b); };
  container.addEventListener('pointerover', (e) => { const c = cellOf(e); if (c) showPop(st, c); });
  st.grid.addEventListener('pointerleave', () => {
    const f = st.byBtn.get(document.activeElement);
    if (f) showPop(st, f); else hidePop(st);
  });
  container.addEventListener('focusin', (e) => { const c = cellOf(e); if (c) { setRoving(st, c); showPop(st, c); } });
  container.addEventListener('focusout', (e) => { if (!st.byBtn.get(e.relatedTarget)) hidePop(st); });
  container.addEventListener('click', (e) => {
    const c = cellOf(e);
    if (!c) return;
    st.touched = true;
    if (c.c.total || c.c.skipped) st.opts.onSelect?.({ ...c.c });
  });
  container.addEventListener('keydown', (e) => onKey(st, e));
  return st;
}

function setLocale(st, locale) {
  st.nf = new Intl.NumberFormat(locale);
  st.fmtMonthYear = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const short = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const narrow = new Intl.DateTimeFormat(locale, { month: 'narrow', timeZone: 'UTC' });
  st.monthShort = []; st.monthNarrow = [];
  for (let m = 0; m < 12; m++) {
    const d = Date.UTC(2001, m, 15);
    st.monthShort.push(short.format(d).replace(/\.$/, ''));
    st.monthNarrow.push(narrow.format(d));
  }
}

function buildRows(st, sum) {
  const had = st.byBtn.get(document.activeElement);
  const focusAt = had && { year: had.year, month: had.month };
  st.rows = []; st.unknownRow = null; st.roving = null;

  const head = el('div', 'tl-row tl-head');
  head.setAttribute('aria-hidden', 'true');
  head.append(el('span', 'tl-yhead'));
  const names = el('div', 'tl-cells');
  for (let m = 0; m < 12; m++) {
    const n = el('span', 'tl-mname');
    n.append(el('span', 'tl-long', st.monthShort[m]), el('span', 'tl-narrow', st.monthNarrow[m]));
    names.append(n);
  }
  head.append(names);

  const frag = [head];
  for (const y of sum.years) {
    const row = makeRow(st, String(y.year), y.year);
    for (let m = 0; m < 12; m++) {
      const btn = el('button', 'tl-cell');
      btn.type = 'button';
      btn.tabIndex = -1;
      btn.setAttribute('aria-describedby', st.pop.id);
      const pctEl = el('span', 'tl-pct');
      btn.append(el('span', 'tl-tank'), el('span', 'tl-flag'), pctEl);
      btn.firstChild.append(el('span', 'tl-fill'));
      const cell = { btn, pctEl, year: y.year, month: m, key: '', sig: '', c: null, label: '' };
      st.byBtn.set(btn, cell);
      row.cells.push(cell);
      row.cellsEl.append(btn);
    }
    st.rows.push(row);
    frag.push(row.el);
  }
  if (sum.unknown.total || sum.unknown.skipped) {
    const row = makeRow(st, 'No date', null);
    row.el.classList.add('tl-row-unknown');
    const btn = el('button', 'tl-cell tl-cell-wide');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.setAttribute('aria-describedby', st.pop.id);
    btn.append(el('span', 'tl-wide-text'), el('span', 'tl-flag'));
    const cell = { btn, year: null, month: null, key: '', sig: '', c: null, label: '' };
    st.byBtn.set(btn, cell);
    row.cells.push(cell);
    row.cellsEl.append(btn);
    st.unknownRow = row;
    frag.push(row.el);
  }
  st.grid.replaceChildren(...frag);
  st.popFor = null;
  hidePop(st);
  const back = focusAt && (focusAt.year == null ? st.unknownRow?.cells[0] : st.cellAt(focusAt.year, focusAt.month));
  if (back) { setRoving(st, back); back.btn.focus({ preventScroll: true }); }
}

function makeRow(st, label, year) {
  const rowEl = el('div', 'tl-row');
  const headEl = el('div', 'tl-yhead');
  const yearEl = el('span', 'tl-year', label);
  const numEl = el('span', 'tl-ynum');
  const bar = el('div', 'tl-bar');
  const fillEl = bar.appendChild(el('div', 'tl-bar-fill'));
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', year == null ? 'Items with no date' : `${label} backed up`);
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  headEl.append(yearEl, numEl, bar);
  const cellsEl = el('div', 'tl-cells');
  rowEl.append(headEl, cellsEl);
  return { el: rowEl, year, numEl, fillEl, bar, cellsEl, cells: [], sig: '' };
}

function updateYearHead(st, row, y) {
  const sig = `${y.total},${y.done},${y.failed},${y.active}`;
  if (sig === row.sig) return;
  row.sig = sig;
  const pct = y.total ? (y.done / y.total) * 100 : 0;
  row.numEl.textContent = `${st.nf.format(y.done)} / ${st.nf.format(y.total)}`;
  row.fillEl.style.width = `${pct}%`;
  row.bar.setAttribute('aria-valuenow', pct.toFixed(1));
  row.el.dataset.state = stateOf(y);
}

function updateCell(st, cell, c, maxMonth) {
  cell.c = c;
  const state = stateOf(c);
  // Every month card is full height so its percentage fits; colour and fill
  // carry done / not done, the count is in the details popover.
  const h = c.total ? 1 : 0;
  const pctText = c.total ? `${state === 'done' ? 100 : Math.floor((c.done / c.total) * 100)}` : '';
  let p = state === 'done' ? 1 : c.total ? c.done / c.total : 0;
  if (p > 0 && p < 0.06) p = 0.06; // a sliver stays visible
  p = Math.round(p * 100) / 100;
  const key = `${state}|${h}|${p}|${c.failed ? 1 : 0}|${c.active ? 1 : 0}|${pctText}`;
  if (key !== cell.key) {
    cell.key = key;
    const b = cell.btn;
    b.dataset.state = state;
    b.style.setProperty('--h', h);
    b.style.setProperty('--p', p);
    b.toggleAttribute('data-failed', !!c.failed);
    b.toggleAttribute('data-active', !!c.active);
    cell.pctEl.textContent = pctText;
    if (pctText) cell.pctEl.dataset.sign = '%'; else delete cell.pctEl.dataset.sign;
    // light text where the dark fill covers the middle of the card
    cell.pctEl.classList.toggle('tl-pct-on-fill', state === 'done' || p >= 0.5);
    cell.pctEl.classList.toggle('tl-pct-zero', pctText === '0');
  }
  const sig = `${c.total},${c.done},${c.failed},${c.active},${c.bytes},${c.videos},${c.skipped}`;
  if (sig !== cell.sig) {
    cell.sig = sig;
    cell.title = st.fmtMonthYear.format(Date.UTC(c.year, c.month, 15));
    cell.label = detail(st, c);
    cell.btn.setAttribute('aria-label', `${cell.title} · ${cell.label}`);
  }
}

function updateUnknownCell(st, cell, c) {
  cell.c = c;
  const state = stateOf(c);
  const b = cell.btn;
  if (b.dataset.state !== state) b.dataset.state = state;
  b.toggleAttribute('data-failed', !!c.failed);
  const sig = `${c.total},${c.done},${c.failed},${c.active},${c.bytes},${c.videos},${c.skipped}`;
  if (sig === cell.sig) return;
  cell.sig = sig;
  cell.title = 'No date';
  cell.label = detail(st, c);
  b.firstChild.textContent = `${st.nf.format(c.total)} with no date in their info`;
  b.setAttribute('aria-label', `No date · ${cell.label}`);
}

// "312 of 540 done · 3 failed · 2.1 GB · 40 videos"
function detail(st, c) {
  const f = (n) => st.nf.format(n);
  if (!c.total) return c.skipped ? `no photos · ${f(c.skipped)} videos skipped` : 'no photos';
  const parts = [c.done === c.total ? `all ${f(c.total)} done` : `${f(c.done)} of ${f(c.total)} done`];
  if (c.active) parts.push(`${f(c.active)} copying now`);
  if (c.failed) parts.push(`${f(c.failed)} failed`);
  if (c.bytes) parts.push(fmtBytes(c.bytes));
  if (c.videos) parts.push(`${f(c.videos)} video${c.videos === 1 ? '' : 's'}`);
  if (c.skipped) parts.push(`${f(c.skipped)} videos skipped`);
  return parts.join(' · ');
}

// "2019 to 2026 done · 2018 in progress · 2004 to 2017 not started"
function updateSummary(st, sum, firstActive) {
  const runs = []; // consecutive years (newest first) in the same state
  for (const y of sum.years) {
    const s = stateOf(y);
    if (s === 'empty') continue;
    const last = runs[runs.length - 1];
    if (last && last.state === s) last.from = y.year;
    else runs.push({ state: s, from: y.year, to: y.year });
  }
  const span = (r) => (r.from === r.to ? `${r.from}` : `${r.from} to ${r.to}`);
  const parts = [];
  for (const [s, word] of [['done', 'done'], ['partial', 'in progress'], ['todo', 'not started']]) {
    const rs = runs.filter((r) => r.state === s);
    if (rs.length) parts.push({ cls: `tl-s-${s}`, text: `${rs.map(span).join(', ')} ${word}` });
  }
  if (firstActive) parts.push({ cls: 'tl-s-now', text: `copying ${st.fmtMonthYear.format(Date.UTC(firstActive.year, firstActive.month, 15))} now` });
  if (sum.total.failed) parts.push({ cls: 'tl-s-failed', text: `${st.nf.format(sum.total.failed)} failed` });
  const key = parts.map((p) => p.cls + p.text).join('|');
  if (key === st.summaryKey) return;
  st.summaryKey = key;
  st.summary.replaceChildren(...parts.flatMap((p, i) => {
    const s = el('span', p.cls, p.text);
    return i ? [document.createTextNode(' · '), s] : [s];
  }));
}

// ---------------------------------------------------------------- popover + keys

function showPop(st, cell) {
  st.popFor = cell;
  if (!cell.c) return;
  if (st.popTitle.textContent !== cell.title) st.popTitle.textContent = cell.title;
  if (st.popText.textContent !== cell.label) st.popText.textContent = cell.label;
  st.pop.hidden = false;
  const r = cell.btn.getBoundingClientRect(), R = st.root.getBoundingClientRect();
  const pw = st.pop.offsetWidth, ph = st.pop.offsetHeight;
  let left = r.left - R.left + r.width / 2 - pw / 2;
  left = Math.max(0, Math.min(left, R.width - pw));
  const above = r.top - ph - 8 >= 0;
  const top = above ? r.top - R.top - ph - 8 : r.bottom - R.top + 8;
  st.pop.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

function hidePop(st) {
  st.popFor = null;
  st.pop.hidden = true;
}

function setRoving(st, cell) {
  if (!cell || st.roving === cell) return;
  if (st.roving) st.roving.btn.tabIndex = -1;
  cell.btn.tabIndex = 0;
  st.roving = cell;
}

// Arrow keys move around the grid; only one cell is a Tab stop.
function onKey(st, e) {
  const cur = st.byBtn.get(e.target);
  if (!cur) { if (e.key === 'Escape') hidePop(st); return; }
  const rows = st.unknownRow ? [...st.rows, st.unknownRow] : st.rows;
  let ri = cur.year == null ? rows.length - 1 : st.rows.findIndex((r) => r.year === cur.year);
  let ci = cur.month ?? 0;
  switch (e.key) {
    case 'ArrowLeft': ci--; break;
    case 'ArrowRight': ci++; break;
    case 'ArrowUp': ri--; break;
    case 'ArrowDown': ri++; break;
    case 'Home': ci = 0; break;
    case 'End': ci = 11; break;
    case 'Escape': hidePop(st); return;
    default: return;
  }
  e.preventDefault();
  ri = Math.max(0, Math.min(ri, rows.length - 1));
  const row = rows[ri];
  const next = row.cells[Math.max(0, Math.min(ci, row.cells.length - 1))];
  st.touched = true;
  setRoving(st, next);
  next.btn.focus();
}

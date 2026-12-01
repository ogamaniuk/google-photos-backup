// Where backups go. Three kinds, one interface:
//   put(item, got, signal) -> { display, open }   store one file
//   have(signal)           -> Map(shortKey -> bytes)  what is already there
//   info(signal)           -> { title, path, files, bytes, free?, consoleUrl? }
//   test(signal)           -> { ok, message }      write + list a tiny test object
//   open(loc)                                      reveal a stored file
// BYOK: the extension talks to the user's own bucket with the user's own keys,
// straight from the browser. Keys stay in this browser's extension storage.

export const DEFAULT_DESTINATION = {
  kind: null, // 'local' | 's3' | 'azure' | 'r2'; null until the user picks one
  local: { url: 'http://127.0.0.1:8787' },
  s3: { bucket: '', region: '', accessKeyId: '', secretAccessKey: '', prefix: 'google-photos/', storageClass: 'STANDARD' },
  azure: { sasUrl: '', prefix: 'google-photos/', tier: '' },
  r2: { endpoint: '', bucket: '', accessKeyId: '', secretAccessKey: '', prefix: 'google-photos/', storageClass: 'STANDARD' },
};

// Storage classes / access tiers the user can pick, cheapest last. Prices are
// list prices per TB a month (AWS us-east-1, Azure East US LRS, R2) to compare
// the options; the provider's price page is the real bill.
// perTB: storage $ per TB-month; put: $ per 1,000 uploads; minDays: billed at least this long.
export const TIERS = {
  s3: [
    { id: 'STANDARD', name: 'Standard', perTB: 23, put: 0.005, minDays: 0, access: 'instant' },
    { id: 'STANDARD_IA', name: 'Standard-IA', perTB: 12.5, put: 0.01, minDays: 30, access: 'instant, fee per GB read' },
    { id: 'GLACIER_IR', name: 'Glacier Instant Retrieval', perTB: 4, put: 0.02, minDays: 90, access: 'instant, fee per GB read' },
    { id: 'GLACIER', name: 'Glacier Flexible Retrieval', perTB: 3.6, put: 0.03, minDays: 90, access: 'only after a restore, which takes minutes to 12 hours', archive: true },
    { id: 'DEEP_ARCHIVE', name: 'Glacier Deep Archive', perTB: 0.99, put: 0.05, minDays: 180, access: 'only after a restore, which takes 12 to 48 hours', archive: true },
  ],
  azure: [
    { id: '', name: 'Account default', note: 'whatever the storage account is set to (Deploy to Azure sets Cool)' },
    { id: 'Hot', name: 'Hot', perTB: 18, minDays: 0, access: 'instant' },
    { id: 'Cool', name: 'Cool', perTB: 10, minDays: 30, access: 'instant, fee per GB read' },
    { id: 'Cold', name: 'Cold', perTB: 4.5, minDays: 90, access: 'instant, fee per GB read' },
    { id: 'Archive', name: 'Archive', perTB: 1, minDays: 180, access: 'only after a rehydration, which takes up to 15 hours (about 1 hour at high priority)', archive: true, note: 'LRS, GRS or RA-GRS storage accounts only' },
  ],
  r2: [
    { id: 'STANDARD', name: 'Standard', perTB: 15, minDays: 0, access: 'instant, no download fees, first 10 GB free' },
    { id: 'STANDARD_IA', name: 'Infrequent Access', perTB: 10, minDays: 30, access: 'instant, $0.01 per GB read' },
  ],
};
export const tierOf = (kind, id) => (TIERS[kind] || []).find((t) => t.id === (id ?? '')) || TIERS[kind]?.[0];

// R2 "S3 API" endpoint from what the user pasted: the account ID, the endpoint
// URL, or the bucket URL shown in the bucket's settings (.../<bucket>).
export function parseR2Endpoint(text) {
  const t = String(text || '').trim();
  if (/^[0-9a-f]{32}$/i.test(t)) return { host: `${t.toLowerCase()}.r2.cloudflarestorage.com`, account: t.toLowerCase(), bucket: null };
  const m = t.match(/^(?:https?:\/\/)?(([0-9a-f]{32})\.(?:[a-z]+\.)?r2\.cloudflarestorage\.com)(?:\/([a-z0-9][a-z0-9-]{1,61}[a-z0-9]))?\/?$/i);
  if (!m) return null;
  return { host: m[1].toLowerCase(), account: m[2].toLowerCase(), bucket: m[3] || null };
}

// Same naming everywhere: <prefix><YYYY-MM>/<last 10 chars of media key>_<original name>
export function safeName(name) {
  return String(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 180) || 'unnamed';
}
export const shortKey = (key) => safeName(key).slice(-10);
export function monthDir(taken) {
  if (!taken) return 'unknown';
  const d = new Date(taken);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
function objectName(prefix, it, got) {
  const p = normPrefix(prefix);
  return `${p}${monthDir(it.taken)}/${shortKey(it.key)}_${safeName(got.name)}`;
}
function normPrefix(p) {
  p = String(p || '').trim().replace(/^\/+/, '');
  return p && !p.endsWith('/') ? p + '/' : p;
}
// The short key is the part of the file name before the first "_".
function shortFromName(name) {
  const base = name.split('/').pop();
  const i = base.indexOf('_');
  return i === 10 ? base.slice(0, 10) : null;
}

export class DestError extends Error {
  constructor(message, { fatal = false, retry = false, full = false } = {}) {
    super(message);
    this.fatal = fatal; // wrong keys / permissions: pause, don't retry 50k times
    this.retry = retry; // network blip: try again soon
    this.full = full; // local disk almost full
  }
}

export function isConfigured(d) {
  if (d.kind === 'local') return !!d.local.url;
  if (d.kind === 's3') return !!(d.s3.bucket && d.s3.accessKeyId && d.s3.secretAccessKey);
  if (d.kind === 'azure') return !!d.azure.sasUrl;
  if (d.kind === 'r2') return !!(parseR2Endpoint(d.r2.endpoint) && d.r2.bucket && d.r2.accessKeyId && d.r2.secretAccessKey);
  return false;
}

export function makeDestination(d) {
  if (d.kind === 's3') return new S3Dest(d.s3);
  if (d.kind === 'azure') return new AzureDest(d.azure);
  if (d.kind === 'r2') return new S3Dest(d.r2, { r2: true });
  if (d.kind === 'local') return new LocalDest(d.local);
  return null;
}

async function call(url, init) {
  try {
    return await fetch(url, init);
  } catch (e) {
    if (init?.signal?.aborted) throw e;
    throw new DestError(`can't reach ${new URL(url).host} (${e.message})`, { retry: true });
  }
}

function xml(text) { return new DOMParser().parseFromString(text, 'application/xml'); }
const tag = (node, name) => node.getElementsByTagName(name)[0]?.textContent ?? null;

// ---------------------------------------------------------------- local ----

class LocalDest {
  constructor(cfg) { this.url = cfg.url.replace(/\/$/, ''); this.kind = 'local'; }
  label() { return 'This computer'; }

  async put(it, got, signal) {
    const qs = new URLSearchParams({
      key: it.key, name: got.name, dir: monthDir(it.taken),
      meta: JSON.stringify({ taken: it.taken, w: it.w, h: it.h, video: it.video, live: it.live, type: got.type }),
    });
    const r = await call(`${this.url}/item?${qs}`, { method: 'PUT', body: got.blob, signal });
    if (r.status === 507) throw new DestError('the backup drive is almost full', { fatal: true, full: true });
    if (!r.ok) throw new DestError(`the receiver answered HTTP ${r.status}`);
    const j = await r.json().catch(() => ({}));
    return { display: j.path || got.name, open: j.file ? { kind: 'local', file: j.file } : null };
  }

  async have(signal) {
    const r = await call(`${this.url}/have?full=1`, { signal });
    if (!r.ok) throw new DestError(`HTTP ${r.status}`);
    return new Map((await r.json()).map((h) => [shortKey(h.key), h.size]));
  }

  async info(signal) {
    const r = await call(`${this.url}/info`, { signal });
    if (!r.ok) throw new DestError(`HTTP ${r.status}`);
    const j = await r.json();
    return { title: 'Backing up to this computer', path: j.root, files: j.files, bytes: j.bytes, free: j.free, layout: j.layout, canOpen: true };
  }

  async test(signal) {
    const i = await this.info(signal);
    return { ok: true, message: `Receiver is running. Files go to ${i.path}.` };
  }

  open(loc) {
    const qs = loc?.file ? `?file=${encodeURIComponent(loc.file)}` : '';
    return fetch(`${this.url}/open${qs}`, { method: 'POST' }).catch(() => {});
  }
}

// ------------------------------------------------------------------- S3 ----
// Signature Version 4, done in the browser with WebCrypto. Payload is sent as
// UNSIGNED-PAYLOAD (allowed over HTTPS), so big videos aren't hashed twice.

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha256hex(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
export const awsEncode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const encodePath = (key) => key.split('/').map(awsEncode).join('/');

// Exported for the signature test against the AWS SDK.
export async function signS3({ method, host, path, query = {}, headers = {}, region, accessKeyId, secretAccessKey, now = new Date() }) {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);
  const payloadHash = 'UNSIGNED-PAYLOAD';
  const h = { host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  for (const [k, v] of Object.entries(headers)) h[k.toLowerCase()] = String(v);
  const names = Object.keys(h).sort();
  const canonicalHeaders = names.map((k) => `${k}:${h[k].trim().replace(/\s+/g, ' ')}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalQuery = Object.keys(query).sort().map((k) => `${awsEncode(k)}=${awsEncode(query[k])}`).join('&');
  const canonicalRequest = [method, path, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256hex(canonicalRequest)].join('\n');
  let k = await hmac('AWS4' + secretAccessKey, day);
  k = await hmac(k, region);
  k = await hmac(k, 's3');
  k = await hmac(k, 'aws4_request');
  const signature = hex(await hmac(k, stringToSign));
  const out = { ...h };
  delete out.host;
  out.authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return out;
}

const R2_ERRORS = {
  InvalidAccessKeyId: 'Cloudflare doesn\'t recognise this Access Key ID. Copy it again from the R2 API token page.',
  SignatureDoesNotMatch: 'The Secret Access Key is wrong. Copy it again (it is shown only once; if lost, create a new R2 API token).',
  AccessDenied: 'The token works but isn\'t allowed to use this bucket. Give the R2 API token "Object Read & Write" on this bucket.',
  Unauthorized: 'Cloudflare refused the key. Check the Access Key ID and Secret Access Key.',
  NoSuchBucket: 'There is no bucket with this name in this Cloudflare account. Check the spelling, and that the endpoint is for the same account.',
  InvalidBucketName: 'That isn\'t a valid bucket name.',
  RequestTimeTooSkewed: 'This computer\'s clock is off. Fix the clock and try again.',
};

const S3_ERRORS = {
  InvalidAccessKeyId: 'AWS doesn\'t recognise this Access key ID. Check it was copied completely.',
  SignatureDoesNotMatch: 'The Secret access key is wrong. Copy it again (it is shown only once when the key is created; if lost, create a new key).',
  AccessDenied: 'The key works but isn\'t allowed to use this bucket. Add the permissions policy from step 3 to the user.',
  NoSuchBucket: 'There is no bucket with this name. Check the spelling.',
  AllAccessDisabled: 'All access to this bucket is disabled.',
  ExpiredToken: 'This key has expired.',
  RequestTimeTooSkewed: 'This computer\'s clock is off. Fix the clock and try again.',
  InvalidBucketName: 'That isn\'t a valid bucket name.',
};

// Cloudflare R2 speaks the same API: path-style on <account>.r2.cloudflarestorage.com, region "auto".
class S3Dest {
  constructor(cfg, { r2 = false } = {}) {
    this.kind = r2 ? 'r2' : 's3';
    this.r2 = r2 ? parseR2Endpoint(cfg.endpoint) : null;
    this.cfg = { ...cfg, bucket: cfg.bucket.trim(), accessKeyId: cfg.accessKeyId.trim(), secretAccessKey: cfg.secretAccessKey.trim() };
    if (r2) this.cfg.region = 'auto';
    this.prefix = normPrefix(cfg.prefix);
    this.tier = tierOf(this.kind, cfg.storageClass);
    this.errors = r2 ? R2_ERRORS : S3_ERRORS;
  }
  label() { return `${this.r2 ? 'r2' : 's3'}://${this.cfg.bucket}/${this.prefix}`; }
  get provider() { return this.r2 ? 'Cloudflare' : 'AWS'; }
  consoleUrl(prefix) {
    if (this.r2) return `https://dash.cloudflare.com/${this.r2.account}/r2/default/buckets/${encodeURIComponent(this.cfg.bucket)}`;
    return `https://s3.console.aws.amazon.com/s3/buckets/${encodeURIComponent(this.cfg.bucket)}?region=${this.cfg.region}&prefix=${encodeURIComponent(prefix)}`;
  }

  // The bucket's region, read from S3 itself so the user doesn't have to know it.
  async region(signal) {
    if (this.cfg.region) return this.cfg.region;
    const r = await call(`https://s3.amazonaws.com/${encodeURIComponent(this.cfg.bucket)}`, { method: 'HEAD', signal });
    const region = r.headers.get('x-amz-bucket-region');
    if (!region) {
      if (r.status === 404) throw new DestError(S3_ERRORS.NoSuchBucket, { fatal: true });
      throw new DestError(`couldn't find the bucket's region (HTTP ${r.status})`, { fatal: true });
    }
    this.cfg.region = region;
    return region;
  }

  async request(method, key, { query = {}, headers = {}, body, signal, retried = false } = {}) {
    const region = await this.region(signal);
    const pathStyle = !!this.r2 || this.cfg.bucket.includes('.');
    const host = this.r2 ? this.r2.host : pathStyle ? `s3.${region}.amazonaws.com` : `${this.cfg.bucket}.s3.${region}.amazonaws.com`;
    const path = (pathStyle ? `/${awsEncode(this.cfg.bucket)}` : '') + '/' + encodePath(key);
    const signed = await signS3({ method, host, path, query, headers, region, accessKeyId: this.cfg.accessKeyId, secretAccessKey: this.cfg.secretAccessKey });
    const qs = Object.keys(query).length ? '?' + Object.keys(query).sort().map((k) => `${awsEncode(k)}=${awsEncode(query[k])}`).join('&') : '';
    let r;
    try {
      r = await call(`https://${host}${path}${qs}`, { method, headers: signed, body, signal });
    } catch (e) {
      // R2 has no endpoint at all for an account ID that doesn't exist (TLS fails).
      if (this.r2 && e instanceof DestError) e.message = `can't reach ${host}. If this keeps happening, check the account ID in the endpoint (Cloudflare → R2 → Account details → S3 API).`;
      throw e;
    }
    if (!r.ok) {
      // Wrong region typed in: S3 says which one is right; use it and retry once.
      const right = r.headers.get('x-amz-bucket-region');
      if (!this.r2 && right && right !== region && !retried) {
        this.cfg.region = right;
        return this.request(method, key, { query, headers, body, signal, retried: true });
      }
      const text = await r.text().catch(() => '');
      const code = text ? tag(xml(text), 'Code') : null;
      const fatal = r.status === 401 || r.status === 403 || r.status === 404 || r.status === 400 || r.status === 301;
      throw new DestError(this.errors[code] || `${this.provider} answered ${r.status}${code ? ` ${code}` : ''}`, { fatal, retry: r.status >= 500 || r.status === 429 });
    }
    return r;
  }

  async put(it, got, signal) {
    const key = objectName(this.prefix, it, got);
    const headers = { 'content-type': got.type || 'application/octet-stream' };
    if (this.tier.id !== 'STANDARD') headers['x-amz-storage-class'] = this.tier.id;
    await this.request('PUT', key, { headers, body: got.blob, signal });
    const url = this.r2 ? this.consoleUrl(key) : `https://s3.console.aws.amazon.com/s3/object/${encodeURIComponent(this.cfg.bucket)}?region=${this.cfg.region}&prefix=${encodeURIComponent(key)}`;
    return { display: `${this.r2 ? 'r2' : 's3'}://${this.cfg.bucket}/${key}`, open: { kind: 'url', url } };
  }

  async list(signal, onPage) {
    let token = null;
    do {
      const query = { 'list-type': '2', prefix: this.prefix, 'max-keys': '1000' };
      if (token) query['continuation-token'] = token;
      const doc = xml(await (await this.request('GET', '', { query, signal })).text());
      onPage([...doc.getElementsByTagName('Contents')].map((c) => ({ name: tag(c, 'Key'), size: Number(tag(c, 'Size')) })));
      token = tag(doc, 'IsTruncated') === 'true' ? tag(doc, 'NextContinuationToken') : null;
    } while (token);
  }

  async have(signal) {
    const m = new Map();
    const counted = { files: 0, bytes: 0 };
    await this.list(signal, (objs) => {
      for (const o of objs) {
        const s = shortFromName(o.name);
        if (s) { m.set(s, o.size); counted.files++; counted.bytes += o.size; }
      }
    });
    this.counted = counted; // only once the whole listing worked
    return m;
  }

  async info(signal) {
    if (!this.counted) await this.have(signal);
    const where = !this.r2 && this.cfg.region ? `region ${this.cfg.region}, ` : '';
    return {
      title: this.r2 ? 'Backing up to Cloudflare R2' : 'Backing up to AWS S3', path: this.label(), files: this.counted.files, bytes: this.counted.bytes,
      layout: `${this.tier.name} · ${where}one folder per month (YYYY-MM)`,
      consoleUrl: this.consoleUrl(this.prefix),
    };
  }

  async test(signal) {
    const region = await this.region(signal);
    await this.request('PUT', `${this.prefix}.photos-backup-test.txt`, { headers: { 'content-type': 'text/plain' }, body: `connection test ${new Date().toISOString()}`, signal });
    await this.request('GET', '', { query: { 'list-type': '2', prefix: this.prefix, 'max-keys': '1' }, signal });
    const tier = this.tier.id === 'STANDARD' ? '' : ` New files go in as ${this.tier.name}.`;
    if (this.r2) return { ok: true, message: `Connected. R2 bucket "${this.cfg.bucket}": writing and listing both work.${tier}` };
    return { ok: true, message: `Connected. Bucket "${this.cfg.bucket}" in ${region}: writing and listing both work.${tier}`, region };
  }

  noteUploaded(bytes) { if (this.counted) { this.counted.files++; this.counted.bytes += bytes; } }
  open(loc) { if (loc?.url) window.open(loc.url, '_blank', 'noopener'); }
}

// ---------------------------------------------------------------- Azure ----
// One "Blob SAS URL" for a container: https://<account>.blob.core.windows.net/<container>?sv=…&sig=…

const AZ_ERRORS = {
  AuthenticationFailed: 'Azure rejected the SAS URL. Copy the "Blob SAS URL" again (the whole line).',
  AuthorizationPermissionMismatch: 'The SAS URL is missing a permission. Generate it with Read, Add, Create, Write and List ticked.',
  AuthorizationFailure: 'Azure refused the request. The storage account may block public network access or this IP.',
  ContainerNotFound: 'There is no such container. Check the URL.',
  AuthorizationResourceTypeMismatch: 'This SAS URL is not for a container. Generate it from the container\'s "Shared access tokens".',
  InvalidHeaderValue: 'Azure refused the access tier. Archive needs a Standard general-purpose v2 account with LRS, GRS or RA-GRS redundancy.',
  FeatureNotSupportedForAccount: 'This storage account can\'t use that access tier. Archive needs LRS, GRS or RA-GRS redundancy: pick Cold instead, or another account.',
};

export function parseSas(sasUrl) {
  let u;
  try { u = new URL(sasUrl.trim()); } catch { throw new DestError('That is not a URL. Paste the "Blob SAS URL" from the container.', { fatal: true }); }
  if (!u.searchParams.get('sig')) throw new DestError('This URL has no SAS token (no "sig=" part). Copy the "Blob SAS URL", not the plain container URL.', { fatal: true });
  const perms = u.searchParams.get('sp') || '';
  const missing = ['w', 'c', 'l'].filter((p) => !perms.includes(p));
  const expiry = u.searchParams.get('se') ? new Date(u.searchParams.get('se')) : null;
  return { base: u.origin + u.pathname.replace(/\/$/, ''), sas: u.search, perms, missing, expiry, account: u.hostname.split('.')[0], container: u.pathname.split('/').filter(Boolean).at(-1) };
}

const AZ_VERSION = '2021-12-02';

class AzureDest {
  constructor(cfg) {
    this.kind = 'azure';
    this.sasUrl = cfg.sasUrl;
    this.prefix = normPrefix(cfg.prefix);
    this.tier = tierOf('azure', cfg.tier);
  }
  get p() { return (this._p ??= parseSas(this.sasUrl)); }
  label() { return `${this.p.account}/${this.p.container}/${this.prefix}`; }

  async request(method, url, init = {}) {
    // 2021-12-02 is the first version that knows the Cold tier.
    const { okCodes, ...rest } = init;
    const r = await call(url, { method, ...rest, headers: { 'x-ms-version': AZ_VERSION, ...(init.headers || {}) } });
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      const code = (text ? tag(xml(text), 'Code') : null) || r.headers.get('x-ms-error-code');
      if (okCodes?.includes(code)) return r;
      const fatal = r.status === 403 || r.status === 404 || r.status === 400;
      throw new DestError(AZ_ERRORS[code] || `Azure answered ${r.status}${code ? ` ${code}` : ''}`, { fatal, retry: r.status >= 500 || r.status === 429 });
    }
    return r;
  }

  blobUrl(name) { return `${this.p.base}/${encodePath(name)}${this.p.sas}`; }

  async put(it, got, signal) {
    const name = objectName(this.prefix, it, got);
    const headers = { 'x-ms-blob-type': 'BlockBlob', 'content-type': got.type || 'application/octet-stream' };
    if (this.tier.id) headers['x-ms-access-tier'] = this.tier.id;
    // An archived blob can't be overwritten. Same name = the same photo already
    // stored (an earlier try whose answer got lost), so that counts as done.
    await this.request('PUT', this.blobUrl(name), { headers, body: got.blob, signal, okCodes: ['BlobArchived'] });
    return { display: `${this.p.account}/${this.p.container}/${name}`, open: null };
  }

  async have(signal) {
    const m = new Map();
    const counted = { files: 0, bytes: 0 };
    let marker = '';
    do {
      const url = `${this.p.base}${this.p.sas}&restype=container&comp=list&maxresults=5000&prefix=${encodeURIComponent(this.prefix)}${marker ? `&marker=${encodeURIComponent(marker)}` : ''}`;
      const doc = xml(await (await this.request('GET', url, { signal })).text());
      for (const b of doc.getElementsByTagName('Blob')) {
        const s = shortFromName(tag(b, 'Name') || '');
        const size = Number(tag(b, 'Content-Length'));
        if (s) { m.set(s, size); counted.files++; counted.bytes += size; }
      }
      marker = tag(doc, 'NextMarker') || '';
    } while (marker);
    this.counted = counted;
    return m;
  }

  async info(signal) {
    if (!this.counted) await this.have(signal);
    const exp = this.p.expiry;
    return {
      title: 'Backing up to Azure Blob Storage', path: this.label(), files: this.counted.files, bytes: this.counted.bytes,
      layout: `${this.tier.id ? `${this.tier.name} tier · ` : ''}one folder per month (YYYY-MM)${exp ? ` · access expires ${exp.toISOString().slice(0, 10)}` : ''}`,
      consoleUrl: 'https://portal.azure.com/#browse/Microsoft.Storage%2FStorageAccounts',
    };
  }

  async test(signal) {
    const p = this.p;
    if (p.missing.length) {
      const names = { w: 'Write', c: 'Create', l: 'List' };
      throw new DestError(`This SAS URL is missing ${p.missing.map((x) => names[x]).join(', ')} permission${p.missing.length > 1 ? 's' : ''}. Generate a new one with Read, Add, Create, Write and List ticked.`, { fatal: true });
    }
    if (p.expiry && p.expiry < new Date()) throw new DestError(`This SAS URL expired on ${p.expiry.toISOString().slice(0, 10)}. Generate a new one with a later expiry.`, { fatal: true });
    // Archive needs LRS/GRS/RA-GRS. Ask the account what it is; carry on if it won't say.
    if (this.tier.id === 'Archive') {
      const a = await call(`${p.base}${p.sas}&restype=account&comp=properties`, { method: 'GET', headers: { 'x-ms-version': AZ_VERSION }, signal }).catch(() => null);
      const sku = a?.ok ? a.headers.get('x-ms-sku-name') || '' : '';
      if (/ZRS|Premium/i.test(sku)) throw new DestError(`This storage account is ${sku.replace('_', ' ')}, which can't use the Archive tier (only LRS, GRS or RA-GRS can). Pick Cold, or use another storage account.`, { fatal: true });
    }
    // The test file goes in as Hot when a tier is picked: an archived test file
    // couldn't be overwritten by the next test.
    await this.request('PUT', this.blobUrl(`${this.prefix}.photos-backup-test.txt`), {
      headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': 'text/plain', ...(this.tier.id ? { 'x-ms-access-tier': 'Hot' } : {}) },
      body: `connection test ${new Date().toISOString()}`, signal,
    });
    await this.request('GET', `${p.base}${p.sas}&restype=container&comp=list&maxresults=1`, { signal });
    const soon = p.expiry && p.expiry - Date.now() < 14 * 86400_000;
    const tier = this.tier.id ? ` New files go in as ${this.tier.name}.` : '';
    return { ok: true, message: `Connected to container "${p.container}" in storage account "${p.account}": writing and listing both work.${tier}${soon ? ` Note: access expires ${p.expiry.toISOString().slice(0, 10)}; a full backup may take longer.` : ''}` };
  }

  noteUploaded(bytes) { if (this.counted) { this.counted.files++; this.counted.bytes += bytes; } }
  open() {}
}

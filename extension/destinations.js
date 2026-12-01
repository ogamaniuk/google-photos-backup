// Where backups go. Three kinds, one interface:
//   put(item, got, signal) -> { display, open }   store one file
//   have(signal)           -> Map(shortKey -> bytes)  what is already there
//   info(signal)           -> { title, path, files, bytes, free?, consoleUrl? }
//   test(signal)           -> { ok, message }      write + list a tiny test object
//   open(loc)                                      reveal a stored file
// BYOK: the extension talks to the user's own bucket with the user's own keys,
// straight from the browser. Keys stay in this browser's extension storage.

export const DEFAULT_DESTINATION = {
  kind: null, // 'local' | 's3' | 'azure'; null until the user picks one
  local: { url: 'http://127.0.0.1:8787' },
  s3: { bucket: '', region: '', accessKeyId: '', secretAccessKey: '', prefix: 'google-photos/' },
  azure: { sasUrl: '', prefix: 'google-photos/' },
};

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
  return false;
}

export function makeDestination(d) {
  if (d.kind === 's3') return new S3Dest(d.s3);
  if (d.kind === 'azure') return new AzureDest(d.azure);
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

class S3Dest {
  constructor(cfg) {
    this.kind = 's3';
    this.cfg = { ...cfg, bucket: cfg.bucket.trim(), accessKeyId: cfg.accessKeyId.trim(), secretAccessKey: cfg.secretAccessKey.trim() };
    this.prefix = normPrefix(cfg.prefix);
  }
  label() { return `s3://${this.cfg.bucket}/${this.prefix}`; }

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
    const dotted = this.cfg.bucket.includes('.');
    const host = dotted ? `s3.${region}.amazonaws.com` : `${this.cfg.bucket}.s3.${region}.amazonaws.com`;
    const path = (dotted ? `/${awsEncode(this.cfg.bucket)}` : '') + '/' + encodePath(key);
    const signed = await signS3({ method, host, path, query, headers, region, accessKeyId: this.cfg.accessKeyId, secretAccessKey: this.cfg.secretAccessKey });
    const qs = Object.keys(query).length ? '?' + Object.keys(query).sort().map((k) => `${awsEncode(k)}=${awsEncode(query[k])}`).join('&') : '';
    const r = await call(`https://${host}${path}${qs}`, { method, headers: signed, body, signal });
    if (!r.ok) {
      // Wrong region typed in: S3 says which one is right; use it and retry once.
      const right = r.headers.get('x-amz-bucket-region');
      if (right && right !== region && !retried) {
        this.cfg.region = right;
        return this.request(method, key, { query, headers, body, signal, retried: true });
      }
      const text = await r.text().catch(() => '');
      const code = text ? tag(xml(text), 'Code') : null;
      const fatal = r.status === 403 || r.status === 404 || r.status === 400 || r.status === 301;
      throw new DestError(S3_ERRORS[code] || `AWS answered ${r.status}${code ? ` ${code}` : ''}`, { fatal, retry: r.status >= 500 || r.status === 429 });
    }
    return r;
  }

  async put(it, got, signal) {
    const key = objectName(this.prefix, it, got);
    await this.request('PUT', key, { headers: { 'content-type': got.type || 'application/octet-stream' }, body: got.blob, signal });
    const url = `https://s3.console.aws.amazon.com/s3/object/${encodeURIComponent(this.cfg.bucket)}?region=${this.cfg.region}&prefix=${encodeURIComponent(key)}`;
    return { display: `s3://${this.cfg.bucket}/${key}`, open: { kind: 'url', url } };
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
    return {
      title: 'Backing up to AWS S3', path: this.label(), files: this.counted.files, bytes: this.counted.bytes,
      layout: `${this.cfg.region ? `region ${this.cfg.region}, ` : ''}one folder per month (YYYY-MM)`,
      consoleUrl: `https://s3.console.aws.amazon.com/s3/buckets/${encodeURIComponent(this.cfg.bucket)}?region=${this.cfg.region}&prefix=${encodeURIComponent(this.prefix)}`,
    };
  }

  async test(signal) {
    const region = await this.region(signal);
    await this.request('PUT', `${this.prefix}.photos-backup-test.txt`, { headers: { 'content-type': 'text/plain' }, body: `connection test ${new Date().toISOString()}`, signal });
    await this.request('GET', '', { query: { 'list-type': '2', prefix: this.prefix, 'max-keys': '1' }, signal });
    return { ok: true, message: `Connected. Bucket "${this.cfg.bucket}" in ${region}: writing and listing both work.`, region };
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

class AzureDest {
  constructor(cfg) {
    this.kind = 'azure';
    this.sasUrl = cfg.sasUrl;
    this.prefix = normPrefix(cfg.prefix);
  }
  get p() { return (this._p ??= parseSas(this.sasUrl)); }
  label() { return `${this.p.account}/${this.p.container}/${this.prefix}`; }

  async request(method, url, init = {}) {
    const r = await call(url, { method, ...init, headers: { 'x-ms-version': '2021-08-06', ...(init.headers || {}) } });
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      const code = text ? tag(xml(text), 'Code') : r.headers.get('x-ms-error-code');
      const fatal = r.status === 403 || r.status === 404 || r.status === 400;
      throw new DestError(AZ_ERRORS[code] || `Azure answered ${r.status}${code ? ` ${code}` : ''}`, { fatal, retry: r.status >= 500 || r.status === 429 });
    }
    return r;
  }

  blobUrl(name) { return `${this.p.base}/${encodePath(name)}${this.p.sas}`; }

  async put(it, got, signal) {
    const name = objectName(this.prefix, it, got);
    await this.request('PUT', this.blobUrl(name), {
      headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': got.type || 'application/octet-stream' },
      body: got.blob, signal,
    });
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
      layout: `one folder per month (YYYY-MM)${exp ? ` · access expires ${exp.toISOString().slice(0, 10)}` : ''}`,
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
    await this.request('PUT', this.blobUrl(`${this.prefix}.photos-backup-test.txt`), {
      headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': 'text/plain' }, body: `connection test ${new Date().toISOString()}`, signal,
    });
    await this.request('GET', `${p.base}${p.sas}&restype=container&comp=list&maxresults=1`, { signal });
    const soon = p.expiry && p.expiry - Date.now() < 14 * 86400_000;
    return { ok: true, message: `Connected to container "${p.container}" in storage account "${p.account}": writing and listing both work.${soon ? ` Note: access expires ${p.expiry.toISOString().slice(0, 10)}; a full backup may take longer.` : ''}` };
  }

  noteUploaded(bytes) { if (this.counted) { this.counted.files++; this.counted.bytes += bytes; } }
  open() {}
}

// Recognise whatever the user pastes or drops into the "Back up to" card:
//  - an Azure "Blob SAS URL"                      -> { kind: 'azure', sasUrl }
//  - the access-key .csv file AWS offers to download -> { kind: 's3', accessKeyId, secretAccessKey }
//  - access key ID + secret pasted as text          -> same, plus bucket if an s3://name or ARN is in it
//  - Cloudflare R2 token page text / endpoint URL    -> { kind: 'r2', endpoint, accessKeyId, secretAccessKey, bucket? }
// Returns null when nothing usable is found. Never logs what it parses.

export function parseKeyText(text) {
  if (!text) return null;
  const t = String(text).trim();

  const az = t.match(/https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net\/[^\s?"']+\?[^\s"']*\bsig=[^\s"']+/i);
  if (az) return { kind: 'azure', sasUrl: az[0] };
  if (/\.blob\.core\.windows\.net/i.test(t) && !/sig=/i.test(t)) {
    return { kind: 'azure', error: 'That is the plain container URL. Copy the "Blob SAS URL" instead (it ends with a long "sig=…" part).' };
  }

  const r2 = parseR2(t);
  if (r2) return r2;

  const csv = parseAwsCsv(t);
  if (csv) return csv;

  const id = t.match(/\b(AKIA|ASIA)[A-Z0-9]{16}\b/);
  const secret = t.match(/(?<![A-Za-z0-9/+=])[A-Za-z0-9/+]{40}(?![A-Za-z0-9/+=])/);
  if (id || secret) {
    const out = { kind: 's3' };
    if (id) out.accessKeyId = id[0];
    if (secret) out.secretAccessKey = secret[0];
    const bucket = t.match(/arn:aws:s3:::([a-z0-9.-]{3,63})/) || t.match(/s3:\/\/([a-z0-9.-]{3,63})/);
    if (bucket) out.bucket = bucket[1];
    return out;
  }
  return null;
}

// Cloudflare R2: the API-token page shows an Access Key ID (32 hex), a Secret
// Access Key (64 hex) and the S3 endpoint https://<account id>.r2.cloudflarestorage.com
// (a bucket's settings show the same URL with /<bucket> on the end). The account
// ID is also 32 hex, so a lone 32-hex string is only taken as the key ID when
// the text says so or an endpoint names the account.
function parseR2(t) {
  const ep = t.match(/https?:\/\/(([0-9a-f]{32})\.(?:[a-z]+\.)?r2\.cloudflarestorage\.com)(?:\/([a-z0-9][a-z0-9-]{1,61}[a-z0-9]))?/i);
  const secret = t.match(/(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/i);
  const ids = [...t.matchAll(/(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])/gi)].map((m) => m[0]).filter((x) => !ep || x.toLowerCase() !== ep[2].toLowerCase());
  const labelled = /access key id/i.test(t);
  if (!ep && !secret && !(ids.length && labelled)) {
    if (/^[0-9a-f]{32}$/i.test(t)) return { kind: 'r2', error: 'That looks like a Cloudflare ID (32 characters). If it is the Access Key ID, paste it into that field below, or paste the whole token page (Access Key ID, Secret Access Key and the endpoint) here.' };
    return null;
  }
  const out = { kind: 'r2' };
  if (ep) { out.endpoint = `https://${ep[1].toLowerCase()}`; if (ep[3]) out.bucket = ep[3]; }
  if (secret) out.secretAccessKey = secret[0];
  if (ids.length && (ep || labelled || secret)) out.accessKeyId = ids[0];
  return out;
}

// AWS key CSV:"Access key ID,Secret access key" (newer) or
// "User name,Password,Access key ID,Secret access key,Console login link" (older).
function parseAwsCsv(t) {
  const lines = t.split(/\r?\n/).map((l) => l.replace(/^﻿/, '').trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const head = splitCsv(lines[0]).map((h) => h.toLowerCase());
  const iId = head.findIndex((h) => h.includes('access key id'));
  const iSecret = head.findIndex((h) => h.includes('secret access key'));
  if (iId < 0 || iSecret < 0) return null;
  const row = splitCsv(lines[1]);
  const accessKeyId = row[iId]?.trim();
  const secretAccessKey = row[iSecret]?.trim();
  if (!accessKeyId || !secretAccessKey) return null;
  return { kind: 's3', accessKeyId, secretAccessKey, fromCsv: true };
}

function splitCsv(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

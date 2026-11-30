// Talks to the same internal endpoints the photos.google.com web app uses,
// with the user's own signed-in session. Undocumented: expect to patch this file
// when Google changes the web app.

const ORIGIN = 'https://photos.google.com';
let tokens = null;
let reqid = Math.floor(Math.random() * 90000) + 10000;

export async function getTokens(force = false) {
  if (tokens && !force) return tokens;
  // Signed out, photos.google.com redirects to www.google.com/photos/about.
  const res = await fetch(`${ORIGIN}/`, { credentials: 'include', redirect: 'manual' });
  if (res.type === 'opaqueredirect') throw new Error('not signed in to Google Photos (photos.google.com redirects to the sign-in page)');
  const html = await res.text();
  const pick = (k) => (html.match(new RegExp(`"${k}":"([^"]*)"`)) || [])[1];
  const at = pick('SNlM0e');
  if (!at) throw new Error('not signed in to Google Photos (no session token on photos.google.com)');
  tokens = { at, fsid: pick('FdrFJe'), bl: pick('cfb2h'), account: pick('oPEP7c') };
  return tokens;
}

export async function rpc(rpcid, args, sourcePath = '/') {
  const t = await getTokens();
  reqid += 100000;
  const qs = new URLSearchParams({
    rpcids: rpcid, 'source-path': sourcePath, 'f.sid': t.fsid, bl: t.bl,
    hl: 'en', _reqid: String(reqid), rt: 'c',
  });
  const body = new URLSearchParams({
    'f.req': JSON.stringify([[[rpcid, JSON.stringify(args), null, 'generic']]]),
    at: t.at,
  });
  const r = await fetch(`${ORIGIN}/_/PhotosUi/data/batchexecute?${qs}`, {
    method: 'POST', body, credentials: 'include',
    headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${rpcid} HTTP ${r.status}: ${text.slice(0, 300)}`);
  return parseBatch(text, rpcid);
}

// Response is ")]}'" then length-prefixed JSON chunks; the payload sits in a
// ["wrb.fr", rpcid, "<json string>", ...] entry.
export function parseBatch(text, rpcid) {
  for (const line of text.split('\n')) {
    if (!line.startsWith('[')) continue;
    let arr;
    try { arr = JSON.parse(line); } catch { continue; }
    for (const e of arr) {
      if (Array.isArray(e) && e[0] === 'wrb.fr' && e[1] === rpcid) {
        if (e[2] == null) throw new Error(`${rpcid} returned no data: ${JSON.stringify(e).slice(0, 300)}`);
        return JSON.parse(e[2]);
      }
    }
  }
  throw new Error(`${rpcid}: no payload in response: ${text.slice(0, 300)}`);
}

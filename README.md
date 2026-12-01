# google-backup

Back up what you keep on Google to storage you own (R2, S3, Azure, local disk).
First piece: a browser extension that copies Google Photos originals using the
user's own signed-in session, since the Photos Library API no longer lets apps
read a whole library (March 2025).

## Dashboard

The toolbar icon opens `run.html` as a full tab (focuses it if already open):
Start / Pause / Resume / Rescan / Retry failed, live speed (90 s window), time
left with finish time, per-kind progress, activity log, and settings that apply
mid-run (Gentle / Normal / Fast presets, parallel downloads, pause between
items, max items per hour, include videos, destination).

- What is backed up is tracked twice: per item in the browser (IndexedDB, by
  Google media key) and at the destination (`backup/index.jsonl`). On every
  Start/Resume the dashboard asks the destination what it already holds
  (`GET /have?full=1`) and skips those, so a new browser or a reinstalled
  extension doesn't download everything again.
- Progress lives in the browser: IndexedDB holds every item and its status,
  `chrome.storage` holds settings. Closing the tab or the browser loses at most
  10 s of the timer; items mid-copy go back in the queue; Resume continues.
- Time left = remaining bytes (measured average size per photo and per video)
  ÷ live speed, or the average of earlier runs when paused, never sooner than
  the hourly limit allows.
- Pauses run on a Web Worker timer, so a background tab keeps full speed
  (tested: about 320 items/min hidden, versus 65 to 78 with page timers).
- `run.html?demo=1` runs the same dashboard on a fake 4,000-item library in
  its own database; nothing is downloaded.

## Layout

- `extension/` MV3 extension (Chrome / Edge). `engine.js` scan/queue/workers/
  speed/ETA, `store.js` IndexedDB, `gphotos.js` internal-API client and source,
  `mock.js` demo source, `run.html/css/js` dashboard.
- `receiver/server.mjs` local stand-in for a bucket: `PUT /item` writes a file
  to `backup/`, `GET /have` lists stored keys (resume), `POST /log` for events.
- `tools/cdp.mjs` small DevTools-protocol driver used during development.

Run: `node receiver/server.mjs` (saves to `backup/`; set `BACKUP_DIR` to use another folder or drive; uploads are refused below 2 GB free, `MIN_FREE_GB` to change), load `extension/` unpacked (Developer mode),
click the toolbar icon.

## POC results (2026-11-30, Chrome 158 on Windows, home connection)

Test library: 51,799 items (45,550 photos, 6,249 videos, 920 Live Photos), 2004 to 2026.

| Step | Result |
|---|---|
| List whole library (metadata only) | 119 s, 107 requests of 500 items, 437 items/s |
| Back up 200 photos spread across all years, 3 in parallel | 56 s, 491.6 MB, 3.56 photos/s, 8.8 MB/s, 0 failures |
| Download vs. write time | 98% of the time is the download from Google |
| Originals check | 10/10 spot checks byte-exact with Google's recorded original size; 193/193 JPEGs at full listed resolution; 191 carry EXIF |
| Average photo | 2.46 MB (193 JPEG, 7 PNG) |

Estimate for the whole test library at this speed: photos about 112 GB / 3.6 h;
videos roughly 225 GB / 7 h (video size from only 4 samples, not yet downloaded
end to end). Roughly 11 hours in total for about 340 GB.

## What we learned about the internal API

- Listing: `batchexecute` rpc `lcxiM`, args `[pageToken, null, 500, null, 1, 3]`;
  payload `[items, nextPageToken, lastTimestamp]`. Item: `[mediaKey, [baseUrl, w, h, …], takenMs, dedupKey, tzOffset, uploadedMs, …, {ext}]`;
  `ext` has key `76647426` for videos, `146008172` for Live Photos.
- Item details: rpc `VrseUb`, args `[mediaKey, null, null, null, null]`. Key
  `318563170` = `[[quotaKind, originalBytes, …]]`; `quotaKind 2` (free Pixel
  storage-saver uploads) reports 0 bytes.
- Originals: `baseUrl + "=s0-d-I"` is the original photo, byte-exact.
  `"=d"` is a smaller re-encoded JPEG (2.8 MB vs 3.6 MB original). Videos `"=dv"`.
- Every download needs the session cookies; without them Google returns a
  sign-in page. A server cannot pull the files on its own; the browser must.
- From page context, photo URLs allow CORS but `=dv` does not, so videos need
  the extension's host permissions.

## Open items

- Videos end to end through the extension (`=dv`), and Live Photo motion part.
- Album membership, captions, favorites into a sidecar JSON.
- Edits: check whether `=s0-d-I` returns the edited or the untouched original.
- Real bucket targets (R2 / S3 multipart, Azure Blob) with scoped keys.
- Pace and caps to avoid tripping Google's abuse systems on full runs.

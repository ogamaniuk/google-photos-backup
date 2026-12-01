# Contributing

Thanks for helping. Bug reports, fixes and clear write-ups of what broke are
all welcome.

## Reporting a problem

Open an issue and include:

- Browser and version (Chrome or Edge), and the extension version.
- Destination: AWS S3, Azure, Cloudflare R2, or This PC, and the storage class.
- What you did and what happened. A screenshot of the dashboard with the
  **Activity** list helps most; error lines say what went wrong.
- Rough numbers if it is about speed: items done, speed, time left.

Please **remove** anything private before posting: your email address, bucket
or storage account names if you want, and above all any keys or SAS URLs
(anything with `sig=` in it). For security problems, see
[SECURITY.md](SECURITY.md) instead of opening an issue.

## Development setup

No build step, no dependencies.

1. Clone the repo.
2. `chrome://extensions` (or `edge://extensions`) → **Developer mode** →
   **Load unpacked** → pick `extension/`.
3. Click the toolbar icon to open the dashboard.
4. After changing code, click the reload icon on the extensions page and
   reload the dashboard tab.

Useful while working:

- **Demo mode:** `chrome-extension://<id>/run.html?demo=1` runs the dashboard
  on a fake 4,000-item library in its own database. No Google account, no
  bucket, nothing is downloaded or uploaded. Use it for UI work.
- **Local receiver:** `node receiver/server.mjs` saves to `backup/` (or
  `BACKUP_DIR`) so you can test real downloads without a cloud bucket.
- **Release zip:** `powershell tools/pack.ps1` builds
  `dist/photos-backup-extension-<version>.zip`.

Test by hand with [TESTING.md](TESTING.md) before sending a change that
touches downloading, uploading or progress.

## Pull requests

- Keep each pull request to one change, and say what you tested
  (browser, destination, roughly how many items).
- Plain JavaScript modules, no frameworks, no new dependencies, no build
  step. The extension must not load code from anywhere at run time.
- Do not add network calls to anything except Google Photos and the user's
  configured destination. No analytics, no telemetry. This is a hard rule.
- User-facing text: plain English, short sentences, say what to do next.
- Bump `version` in `extension/manifest.json` only when preparing a release,
  and add a line to [CHANGELOG.md](CHANGELOG.md).

## When Google changes the web app

The extension uses the internal endpoints of photos.google.com, not a public
API. These are the places that break first. All of them are in
`extension/gphotos.js`.

- **Session tokens.** The extension loads `https://photos.google.com/` and
  reads values from the page's `WIZ_global_data`: `SNlM0e` (the request
  token), `FdrFJe` (session ID), `cfb2h` (build label) and `oPEP7c` (the
  signed-in account email). If the extension page cannot use the session
  directly, it falls back to a content script in an open photos.google.com
  tab (`content.js`), which makes the same-origin request for it.
- **Listing.** `POST /_/PhotosUi/data/batchexecute` with rpc `lcxiM` and
  arguments `[pageToken, null, 500, null, 1, 3]`. The payload is
  `[items, nextPageToken, lastTimestamp]`. Items are found by shape: an array
  whose first element is a string starting with `AF1Qip` and whose second
  element starts with a `https://` link. Item:
  `[mediaKey, [baseUrl, width, height, …], takenMs, …, {ext}]`. In `ext`, key
  `76647426` marks a video and `146008172` a Live Photo. Two other argument
  shapes are tried if the first returns nothing.
- **Size estimate.** The same rpc with a timestamp as the second argument lists
  items older than that time. The estimate bisects for the oldest item, samples
  density at 12 points, and integrates.
- **Fresh download link.** rpc `VrseUb` with `[mediaKey, null, null, null,
  null]`. Used when a stored link has expired (HTTP 403, 404 or 410).
- **Originals.** `baseUrl + "=s0-d-I"` is the original photo, byte for byte.
  `"=d"` is a re-encoded JPEG and is not the original. Videos use `"=dv"`.
  Every download needs the Google session cookies; without them Google answers
  with an HTML sign-in page, which the extension treats as "signed out".
- **Hosts.** Downloads come from `*.googleusercontent.com`,
  `*.usercontent.google.com` and `lh3.google.com`. If Google moves them, a new
  host permission is needed in `manifest.json`.

If you fix a breakage, please say in the pull request what changed on
Google's side and how you checked that photos are still byte-for-byte
originals (compare a few file sizes with what Google Photos shows under
**Info**).

## License

By contributing you agree that your contribution is licensed under the
[MIT License](LICENSE).

# Store listing: Chrome Web Store and Microsoft Edge Add-ons

Text and answers to paste into the Chrome Web Store Developer Dashboard and
Microsoft Partner Center. Checked against `extension/manifest.json` version
0.6.0; recheck the permissions section if the manifest changes.

## Name

Do not start the name with "Google", and do not use Google's logos or the
Google Photos pinwheel in the icon or screenshots. Describe compatibility
with "for Google Photos".

Options, best first:

1. **Photos Backup for Google Photos**
2. Original Photos Backup for Google Photos
3. Own Your Photos: Backup for Google Photos

The manifest uses option 1: `name` "Photos Backup for Google Photos",
`short_name` and `action.default_title` "Photos Backup". The store listing
name must match the manifest `name`.

## Short description (max 132 characters)

The Chrome Web Store takes the summary from the manifest `description`.

Current manifest `description` (131 characters):

> Copy your whole Google Photos library, original files, to your own AWS S3, Azure or Cloudflare R2 storage. Your keys, no middleman.

Alternatives:

- (119) Copy your whole Google Photos library, as original files, to your own S3, Azure or R2 storage. No servers, no tracking.
- (126) Back up all your Google Photos originals to your own S3, Azure or Cloudflare R2 storage. Your keys, no middleman, no tracking.
- (130) Copies every photo and video in your Google Photos library, as originals, to storage you own: AWS S3, Azure Blob or Cloudflare R2.

## Full description

```
Photos Backup copies your whole Google Photos library, as original files, to storage you own: your own Amazon S3 bucket, Azure Blob Storage container or Cloudflare R2 bucket.

You bring your own keys. Each file goes straight from your browser to your bucket. There is no server in between, no account to create, and no analytics.

WHY
If your only copy of your photos is in one Google account, losing access to that account means losing the photos. This makes a second, complete copy that you control.

WHAT IT DOES
- Copies original files, not re-encoded copies. Photos match the size Google records for the original; videos are the full files.
- Resumes. Progress is saved in your browser after every file. Close the tab or the browser, come back, press Resume.
- Skips what is already in your bucket, even after a reinstall or from another computer.
- Speed presets: Gentle (1 at a time, at most 1,500 items an hour), Normal (3 in parallel), Fast (6 in parallel), or your own settings.
- Include or leave out videos.
- Live speed, time left and expected finish time.
- "By date" view: a year by month grid showing how much of each month is backed up.
- Activity log with one line per saved file.
- Stops by itself and tells you why when uploads keep failing, your storage refuses the keys, or Google signs you out.
- One Google account per backup. It will not mix two libraries.
- Files are saved by month: google-photos/2024-07/<id>_<original file name>.
- Pick a storage class for each destination, from Standard down to AWS Glacier Deep Archive or Azure Archive (about $1 per TB a month), and see the monthly cost for your library before you start. Archive classes are the cheapest for a just-in-case copy, but files take hours to restore.

EASY SETUP
- Paste or drop your key: the extension recognises an Azure Blob SAS URL, the access-key .csv file from AWS, or the Cloudflare R2 token page, fills in the fields and tests the connection.
- Deploy to Azure: one button creates a storage account and a private container and gives you the URL to paste.
- AWS: step-by-step guide inside the extension, with a ready-made policy that limits the key to your one bucket.
- Cloudflare R2: step-by-step guide inside the extension for a token limited to your one bucket.

SPEED
On a real library of about 52,000 items (340 GB), listing took 2 minutes and copying ran at about 9 MB/s on a home connection: roughly 11 hours in total. Most of the time is the download from Google.

PRIVACY
- No data is sent to the developer or any third party. No telemetry.
- Your keys are stored only in your browser and sent only to AWS, Azure or Cloudflare R2.
- It only reads from Google Photos. It never changes or deletes anything in your Google account.
- Open source (MIT): https://github.com/ogamaniuk/google-photos-backup

GOOD TO KNOW
- Google closed full-library access in its Photos Library API in March 2025, so this extension uses the same internal requests as the photos.google.com web app, with your signed-in session. It can stop working when Google changes its web app; fixes are published on GitHub.
- You need your own AWS, Azure or Cloudflare account and pay them for storage.
- Not copied yet: albums, captions, favorites, the motion part of Live Photos. Files over about 2 GB may fail. Edits made after backup are not re-copied, and deleting a photo in Google Photos never deletes it from your backup.
- Google's terms discourage automated access. Use the Gentle preset if you want the most cautious pace. You are responsible for your own account.

Google Photos is a trademark of Google LLC. This extension is not affiliated with or endorsed by Google.
```

## Category

- **Chrome Web Store:** Productivity → Tools (fallback: Productivity → Workflow & Planning).
- **Edge Add-ons:** Productivity.

## Language

English.

## Single purpose (Chrome Web Store, Privacy practices tab)

> Back up the user's Google Photos library, as original files, to cloud storage or a local folder that the user owns and configures.

## Permission justifications

One entry per permission in `extension/manifest.json`.

| Permission | Justification |
|---|---|
| `storage` | Saves the user's settings (speed, include videos) and the destination they configure, including their own AWS or Cloudflare R2 access key or Azure SAS URL and the storage class, in local extension storage so a backup can resume later. Nothing is synced or sent anywhere else. |
| `unlimitedStorage` | Backup progress is kept in IndexedDB with one record per photo or video so a run can resume after the tab or browser closes. A typical library has tens of thousands of items, and the backup can run for many hours; the store must not be evicted or hit the default quota midway. |
| `tabs` | 1) When the toolbar icon is clicked, finds an already-open dashboard tab and focuses it instead of opening a second copy. 2) If the dashboard cannot use the Google Photos session directly, finds an open photos.google.com tab to ask its content script to make the same-origin listing request. Tab URLs are not stored or sent anywhere. |
| Content script on `https://photos.google.com/*` | Fallback used only when the extension page cannot use the session directly: it makes same-origin requests to photos.google.com on the extension's behalf and returns the response. It accepts only URLs on photos.google.com, does not read or change the page, and does not run on any other site. |

Host permissions:

| Host | Justification |
|---|---|
| `https://photos.google.com/*` | Reads the user's library list (item IDs, dates, download links) through the same requests the Google Photos web app makes, using the user's signed-in session. Read only. |
| `https://*.googleusercontent.com/*` | Downloads the original photo and video files, which Google Photos serves from this domain. |
| `https://*.usercontent.google.com/*` | Google Photos redirects some original downloads (videos in particular) to this domain. |
| `https://lh3.google.com/*` | Some Google Photos media links are served from this host. |
| `https://*.amazonaws.com/*` | Uploads files to, and lists, the user's own Amazon S3 bucket, and looks up the bucket's region. Used only when the user chooses AWS S3 and enters their own key. |
| `https://*.blob.core.windows.net/*` | Uploads files to, and lists, the user's own Azure Blob Storage container. Used only when the user chooses Azure and enters their own SAS URL. |
| `https://*.r2.cloudflarestorage.com/*` | Uploads files to, and lists, the user's own Cloudflare R2 bucket. Used only when the user chooses Cloudflare R2 and enters their own key. |
| `http://127.0.0.1/*`, `http://localhost/*` | Optional "This PC" destination: sends files to a small receiver program the user runs on their own computer, which saves them to a local folder. |

**Remote code:** No. All JavaScript is included in the package. The extension
does not load or evaluate code from any server.

## Data use disclosure (Chrome Web Store, Privacy practices tab)

The extension handles the data below only to provide its single purpose. None
of it reaches the developer. Declare it anyway: the store asks about data the
extension handles, and declaring it is the safe reading.

| Category | Declare? | What and why |
|---|---|---|
| Personally identifiable information | **Yes** | The Google account email address, read from the Google Photos page, shown in the dashboard and kept in local storage so one backup never mixes two accounts. Never transmitted. |
| Health information | No | |
| Financial and payment information | No | |
| Authentication information | **Yes** | The user's own AWS or Cloudflare R2 access key and secret, or Azure SAS URL, stored locally and sent only to AWS, Azure or Cloudflare R2 to upload the user's files. The extension does not read Google passwords or cookies. |
| Personal communications | No | |
| Location | No | The extension does not read location. Photo files may contain GPS data in their EXIF, which is copied unchanged as part of the file (covered under Website content). |
| Web history | No | |
| User activity | No | |
| Website content | **Yes** | The user's photos, videos and their metadata from photos.google.com, copied to the destination the user configures. |

Certifications (tick all three):

- I do not sell or transfer user data to third parties, outside of the
  approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my
  item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for
  lending purposes.

Note for the reviewer field if asked: data is transferred only to storage the
user owns and configures (their own S3 bucket, Azure container, R2 bucket or
local folder), at the user's request, which is the extension's single purpose.

**Privacy policy URL:**
`https://github.com/ogamaniuk/google-photos-backup/blob/main/PRIVACY.md`

## Edge Add-ons extra fields

- **Privacy policy:** "Yes, this extension accesses personal information"
  → URL above.
- **Website:** `https://github.com/ogamaniuk/google-photos-backup`
- **Support:** `https://github.com/ogamaniuk/google-photos-backup/issues`
- **Search terms** (up to 7): `google photos backup`, `photo backup`,
  `s3 backup`, `azure blob`, `cloudflare r2`, `export photos`,
  `original photos`
  (7 is the limit: `cloudflare r2` replaced `takeout alternative`; swap back
  if you prefer)
- **Notes for certification:** see below.

## Notes for reviewers (both stores)

```
How to test:
1. Sign in to https://photos.google.com in the same browser with any Google account that has a few photos.
2. Click the toolbar icon. A dashboard tab opens and shows the signed-in account.
3. To see the full interface without any account or bucket, open the dashboard and add ?demo=1 to its address (chrome-extension://<id>/run.html?demo=1). It runs on a fake library; nothing is downloaded or uploaded.
4. A real backup needs the reviewer's own AWS S3 bucket, Azure container or Cloudflare R2 bucket. The in-app guide ("Where do I find these?") and the Deploy to Azure button set one up in about 5 minutes. The extension never sends data anywhere except Google Photos (read) and the storage the user configures (write).

The extension uses the Google Photos web app's own requests with the user's signed-in session, because Google's Photos Library API no longer allows reading a whole library. It only reads from Google Photos and never modifies the account.

Source code: https://github.com/ogamaniuk/google-photos-backup
```

## Graphics

Required before submitting:

- **Icon:** `extension/icons/icon-128.png` (16, 32, 48 and 128 are in the
  manifest `icons` field). Check it uses no Google logo or the Google Photos
  pinwheel.
- **Small promo tile** (Chrome Web Store): 440x280: `docs/store/promo-440x280.png`.
- **Store logo** (Edge): 300x300: `docs/store/logo-300x300.png`.
  Both are rendered from `extension/icons/icon.svg` by `node tools/store-art.mjs`.
- Optional: marquee promo tile 1400x560.

## Screenshots (1280x800)

Ready to upload, in this order (demo data, no real account or bucket shown):

1. `docs/store/1-overview.png`: "Your whole library, copied as original files. Live speed and time left."
2. `docs/store/2-by-date.png`: "See month by month what is backed up."
3. `docs/store/3-setup-aws.png`: "Step-by-step setup, with a policy that limits the key to one bucket."
4. `docs/store/4-setup-azure.png`: "Azure in one click with Deploy to Azure, or by hand."
5. `docs/store/5-storage-class.png`: "Pick a storage class, down to Glacier Deep Archive, and see what it costs for your library."

Ideas for later shots from a real backup:

Take them from a real backup into a test bucket. Hide or blur the account
email and bucket names. In demo mode the dashboard says "demo data", which
is fine for the By date and settings shots only.

1. **Overview during a backup.**
   Caption: "Your whole library, copied as original files. Live speed and
   time left."
2. **By date tab** with a mix of finished and unfinished months.
   Caption: "See month by month what is backed up."
3. **Back up to → AWS S3** with the guide open and the bucket-only policy
   showing.
   Caption: "Step-by-step setup, with a policy that limits the key to one
   bucket."
4. **Paste or drop box** having just recognised an Azure SAS URL, test passed.
   Caption: "Paste your key. It fills in the fields and tests the connection."
5. **Activity list** with saved-file lines.
   Caption: "Every saved file, one line each. Click to open it."
6. **Settings** with the speed presets.
   Caption: "Gentle, Normal or Fast. Change it while it runs."
7. **Auto-pause** message (for example after revoking the key mid-run).
   Caption: "If something goes wrong, it stops and tells you why."

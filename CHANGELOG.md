# Changelog

All notable changes to this project. Versions follow
`extension/manifest.json`.

## 0.6.0 (2026-11-30)

**Cloudflare R2 destination**

- Cloudflare R2 as a fourth destination: **AWS S3 | Azure | R2 | This PC**.
  Uses the S3 API at `https://<account id>.r2.cloudflarestorage.com`,
  path-style, region `auto`, signed in the browser with SigV4 like AWS.
- Fields: S3 endpoint or account ID, bucket name, Access Key ID, Secret
  Access Key, folder (default `google-photos/`) and storage class.
- The paste box recognises the R2 token page (Access Key ID, Secret Access
  Key, endpoint) or a bucket's S3 API URL, fills in the fields, asks for the
  bucket name if missing, then tests the connection.
- In-app guide: turn on R2, create a bucket, create an Object Read & Write
  token for that bucket only, paste the keys.
- Plain-language errors for a wrong key, no access to the bucket, a missing
  bucket, and an unknown account ID in the endpoint.
- **Open in Cloudflare** opens the bucket in the Cloudflare dashboard.
- New host permission: `https://*.r2.cloudflarestorage.com/*`.
- New guide: [docs/setup-r2.md](docs/setup-r2.md).

**Storage class and access tier**

- A storage class (AWS, R2) or access tier (Azure) picker for each
  destination. The line under it shows the monthly cost for your scanned
  library, the one-time upload cost (AWS), how files come back and the
  minimum billed days. Archive classes get an amber warning.
- AWS: Standard (default), Standard-IA, Glacier Instant Retrieval, Glacier
  Flexible Retrieval, Glacier Deep Archive. Same IAM policy.
- Azure: Account default (default), Hot, Cool, Cold, Archive. Same SAS
  permissions. Test connection checks that the storage account can use
  Archive (LRS, GRS or RA-GRS only). An archived blob that already exists
  counts as backed up.
- R2: Standard (default) and Infrequent Access.
- Changing the class only affects files uploaded afterwards; progress is not
  reset. The connection-test file is always written as Standard or Hot.
- Resume and "already backed up" work with every class.
- Setup guides: how to choose a class, and how to get archived files back.

### Tested

- Real uploads with the extension's own code: AWS (all five classes, with a
  bucket-only IAM key), Azure (all tiers including Archive) and R2 (Standard
  and Infrequent Access, with a token scoped to one bucket). Each file was
  stored in the class picked and found again by the resume listing.

## 0.5.0 (not released on its own; included in 0.6.0)

First public release. Everything below is new to anyone outside the test
group.

**Backup**

- Copies the whole Google Photos library as original files: photos through
  the `=s0-d-I` link (byte-for-byte originals), videos through the `=dv` link.
- Uses the signed-in Google Photos web session in the same browser. No
  password, no Google API key.
- Estimates the library size in a few seconds, then scans it (about 2 minutes
  per 50,000 items) and copies newest first.
- One Google account per backup; refuses to mix accounts.
- Files saved as `<folder>/<YYYY-MM>/<10-char id>_<original file name>`.

**Destinations (bring your own keys)**

- AWS S3: bucket, access key ID and secret. Region found automatically.
  The setup guide shows a bucket-only IAM policy with your bucket name filled
  in, with a Copy button.
- Azure Blob Storage: one container SAS URL.
- This PC: a folder on your computer through the local receiver
  (`receiver/server.mjs`, developer option).
- Paste or drop your key: one box that recognises an Azure Blob SAS URL or the
  access-key `.csv` file AWS lets you download, fills in the fields and tests
  the connection.
- Deploy to Azure: a template (`deploy/azure.json`) that creates a storage
  account and a private container and outputs the SAS URL to paste.
- Test connection writes a small test file and lists the folder.
- Switching destination copies everything to the new place; the library scan
  is kept.

**Progress and control**

- Progress kept in the browser (IndexedDB). Close the tab or the browser and
  press Resume to continue.
- On every Start and Resume, lists the destination and skips files already
  there, even from a fresh browser.
- Speed presets: Gentle (1 at a time, at most 1,500 items an hour), Normal
  (3 parallel), Fast (6 parallel), or custom parallel downloads, pause between
  items and maximum per hour. Changes apply during a run.
- Include or leave out videos.
- Live speed, time left and expected finish time.
- By date tab: a year by month grid with the percentage backed up for each
  month.
- Activity log with one clickable line per saved file.
- Auto-pause with a plain-English reason when copies keep failing, the
  destination refuses the keys, Google signs you out, or the local disk is
  nearly full.
- Failed items are retried up to 3 times; **Retry failed** queues them again.
- Demo mode (`run.html?demo=1`) on a fake library.

**Known limits**

- Files over about 2 GB may fail.
- Edits made in Google Photos after backup are not re-copied.
- Deletions in Google Photos never delete from the backup.
- Live Photos: still image only.
- Albums, captions and favorites are not exported yet.

## 0.4.x (test builds)

Test builds shared with a small group of testers. Not published.

- **0.4.3:** By date shows a percentage on every month.
- **0.4.2:** Activity shows one short clickable line per saved file.
- **0.4.1:** By date tab (year by month grid). Switching destination copies
  everything again for the new place.
- **0.4.0:** AWS S3 and Azure Blob destinations with your own keys, in-app
  setup guides, Test connection, tester guide and pack script.

## 0.1.0 to 0.3.0 (prototypes)

Internal proof of concept: listing through the web app's internal endpoints,
original downloads, local receiver, dashboard with progress in IndexedDB,
library size estimate, auto-pause on repeated failures.

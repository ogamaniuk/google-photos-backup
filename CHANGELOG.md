# Changelog

All notable changes to this project. Versions follow
`extension/manifest.json`.

## 0.5.0 (first public release)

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

# Privacy Policy

**Photos Backup for Google Photos** (browser extension)
Last updated: 2026-11-30

This extension copies your Google Photos library to storage that you own and
configure. It has no server, no user accounts and no analytics. The people who
make it never receive your photos, your keys, or anything else about you.

## What the extension accesses

From Google Photos, using the session of the Google account you are signed in
to in the same browser:

- **Library metadata:** each item's ID, download link, width and height, date
  taken, and whether it is a photo, a video or a Live Photo.
- **Your photos and videos:** the original files, downloaded one by one.
- **Your Google account email address,** read from the Google Photos page. It
  is used only to show which account is being backed up and to stop one
  backup from mixing two accounts.
- **Page tokens** from photos.google.com that the web app itself uses to make
  requests. They are kept in memory while the dashboard is open and are not
  saved.

The extension does not read or store your Google cookies or password. Your
browser attaches its own cookies to requests to Google, as it does when you
use photos.google.com yourself.

The extension only reads from Google Photos. It never changes or deletes
anything in your Google account.

## Where your data goes

Your photos and videos go **only to the destination you configure**:

- your own Amazon S3 bucket (`*.amazonaws.com`),
- your own Azure Blob Storage container (`*.blob.core.windows.net`),
- your own Cloudflare R2 bucket (`*.r2.cloudflarestorage.com`), or
- a folder on your own computer, through the local receiver program
  (`127.0.0.1` or `localhost`).

Each file is uploaded straight from your browser to that destination. What is
sent with each file: its contents, its original file name, its content type,
and a storage path made of the month it was taken and a short part of its
Google ID. The local receiver also records the date taken, width, height and
photo or video type in its index file on your computer.

Your AWS keys, R2 keys or Azure SAS URL are sent only to AWS, Azure or
Cloudflare R2, as part of the requests that upload and list your files. AWS
and R2 secrets are used to sign requests in the browser and are never sent
themselves.

Nothing is sent to the developers of this extension or to any other third
party. There is no telemetry, no analytics, no crash reporting, no ads, and no
remote code.

The links in the setup guides (AWS console, Azure portal, the Deploy to Azure
button, Cloudflare dashboard) open those providers' own websites in a new tab when you click them.
What you do there is covered by their privacy policies.

## What is stored in your browser

All of this is stored locally in your browser profile:

- **Progress** (IndexedDB): one record per library item with its ID, download
  link, date taken, size, backup status and the last error, if any; plus the
  account email, scan times, and the last 100 lines of the activity log.
- **Settings** (extension storage): speed settings, whether to include videos,
  and the destination with its storage class, **including your AWS or R2
  access key and secret or your Azure SAS URL**.
- **Which tab you had open** in the dashboard.

This data is **not encrypted at rest** beyond whatever protection your
operating system and browser give your profile. Anyone who can use your
browser profile, or read its files, can read your keys. Use keys that can
reach only one bucket or container. See [SECURITY.md](SECURITY.md).

## How to delete your data

- **Progress and keys in the browser:** remove the extension
  (`chrome://extensions` or `edge://extensions` → Remove). The browser deletes
  its stored data. To keep the extension but clear progress, use
  **Forget all progress** in the dashboard settings.
- **Your keys at the provider:** delete or deactivate the AWS access key,
  delete the R2 API token, or rotate the Azure storage account keys. The setup
  guides show how.
- **Your backup files:** they stay in your bucket, container or folder, under
  your control. Removing the extension never deletes them. Delete them with
  your provider's tools if you want them gone.

## Children

The extension is not directed at children and collects no data from anyone.

## Changes

Changes to this policy are made in this file in the project's public
repository, where the full history is visible.

## Contact

Open an issue at
https://github.com/ogamaniuk/google-photos-backup/issues.
For a security problem, use private vulnerability reporting instead (see
[SECURITY.md](SECURITY.md)).

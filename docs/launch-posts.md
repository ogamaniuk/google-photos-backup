# Launch posts (drafts)

Drafts for Show HN, X and Reddit. Before posting: check every number against
the README, check the links, and replace "coming soon" if the store listings
are live. No fake quotes, no invented user counts, no claims about why Google
does anything.

Repo: https://github.com/ogamaniuk/google-photos-backup

---

## Show HN

**Title** (under 80 characters):

> Show HN: Back up your whole Google Photos library to your own S3, Azure or R2

**URL:** the GitHub repo.

**Text:**

> I built a Chrome/Edge extension that copies a whole Google Photos library, as original files, into storage you own: your own S3 bucket, Azure Blob container or Cloudflare R2 bucket, in any storage class down to Glacier Deep Archive or Azure Archive. You paste your own keys; uploads go straight from the browser to your bucket. There is no server in between and no analytics. MIT licensed.
>
> Why: after the recent reports of people being locked out of their Google accounts and losing Photos and Gmail overnight, I wanted a second copy of 22 years of photos that does not depend on one account.
>
> Why an extension: Google closed full-library access in the Photos Library API in March 2025. So the extension uses the same internal requests the photos.google.com web app makes, with your signed-in session. The download links only work with your Google cookies (without them you get a sign-in page), so the copying has to happen in the browser. The honest downside: it can break whenever Google changes the web app.
>
> Some details that took a while to find:
>
> - The well-known `=d` download suffix gives you a re-encoded JPEG, smaller than the original. `=s0-d-I` returns the original; spot checks matched the size Google records for the original byte for byte. Videos come through `=dv` and matched exactly.
> - Google gives no item count, so before scanning it estimates the library size by bisecting for the oldest item and sampling density at 12 points in time. It lands within about 5% in about 3 seconds.
> - S3 and R2 requests are signed in the browser (SigV4 with WebCrypto). Azure uses a container SAS URL. There is a Deploy to Azure template that creates a private container and outputs the SAS URL.
>
> Numbers from my library (51,799 items, 2004 to 2026, home connection): listing the whole library took 119 s. Copying with 3 parallel downloads ran at about 8.8 MB/s, 3.6 photos/s; about 98% of the time is the download from Google. The whole thing is about 340 GB and roughly 11 hours.
>
> It resumes after you close the browser (progress in IndexedDB), checks the bucket and skips what is already there, and pauses with a plain reason if uploads keep failing or the keys are refused. There is a Gentle mode (one at a time, max 1,500 an hour) for people who want to look as much like normal use as possible.
>
> Limits: files over about 2 GB may fail; Live Photos are still image only; albums, captions and favorites are not exported yet; edits after backup are not re-copied. It is not affiliated with Google, and Google's terms discourage automated access, so use it on your own account and at your own judgement.
>
> Install is from the release zip for now (Load unpacked); Chrome Web Store and Edge Add-ons listings are coming soon. I would like to hear where setup is confusing, and whether anyone wants other S3-compatible targets (B2, MinIO) next.

---

## X / Twitter thread

**1/**
I built an open-source Chrome/Edge extension that copies your whole Google Photos library, as original files, to your own S3, Azure or Cloudflare R2 storage.

Your keys. Straight from your browser to your bucket. No server in between, no tracking.

github.com/ogamaniuk/google-photos-backup

**2/**
Why: the recent reports of people locked out of their Google accounts, losing Photos and Gmail overnight. If one account holds your only copy, one lockout is enough.

**3/**
Google closed full-library access in the Photos Library API in March 2025. So this uses the same requests the photos.google.com web app makes, with your signed-in session.

Honest downside: it can break when Google changes the web app.

**4/**
Originals matter. The usual `=d` download link gives a re-encoded, smaller JPEG. The extension uses `=s0-d-I`, which matched the size Google records for the original. Videos come through `=dv` and matched exactly.

**5/**
Real numbers, 51,799 items from 2004 to 2026, home connection:
- full library listed in 119 s
- copying at about 8.8 MB/s, 3.6 photos/s
- about 340 GB, roughly 11 hours
98% of the time is the download from Google.

**6/**
It resumes after you close the browser, skips what is already in your bucket, shows month-by-month progress, and stops with a plain reason if something goes wrong.

Setup: paste your key (Azure SAS URL, AWS .csv, R2 token page) and it fills in and tests the connection.

**7/**
Limits: files over ~2 GB may fail, Live Photos are still image only, albums and captions are not exported yet.

Not affiliated with Google. MIT licensed. Feedback on setup very welcome.

github.com/ogamaniuk/google-photos-backup

---

## Reddit: r/googlephotos

**Title:**

> I made a free, open-source extension that copies your whole Google Photos library (originals) to your own S3, Azure or R2 storage

**Body:**

> After the recent reports of people getting locked out of their Google accounts, I wanted a full second copy of my Photos library that I control. Takeout works, but it gives you zip files to download and unpack, and starting over every time I want new photos was not something I would keep doing.
>
> So I built a Chrome/Edge extension. It copies every photo and video, as the original file, into storage you own: your own Amazon S3 bucket, Azure Blob container or Cloudflare R2 bucket. You set up the storage once (about 5 minutes; there are step-by-step guides and a one-click Deploy to Azure button) and paste the key into the extension.
>
> What it does:
> - Original files, not compressed copies. Photos matched the size Google records for the original.
> - Resumes after you close the browser. Run it again later and it skips everything already backed up.
> - Saved by month: `2024-07/<id>_IMG_1234.jpg`.
> - Month-by-month progress view.
> - Gentle / Normal / Fast speed settings.
>
> On my library (about 52,000 items, 2004 to 2026) the whole backup is about 340 GB and took roughly 11 hours on a home connection.
>
> Things to know before you try it:
> - It uses the Photos website's own internal requests with your signed-in session, because Google no longer lets apps read a whole library through its API. It can break when Google changes the site.
> - You pay AWS, Azure or Cloudflare for the storage. An archive class (Glacier Deep Archive, Azure Archive) is about $1 per TB a month, but files take hours to restore. Check their pricing pages.
> - Not copied yet: albums, captions, favorites, the motion part of Live Photos. Files over about 2 GB may fail.
> - It only reads. Deleting something in Google Photos never deletes it from your backup, and the extension never changes your Google account.
> - It is not affiliated with Google. Google's terms discourage automated access, so use the Gentle setting if you want to be careful.
>
> Free and MIT licensed: https://github.com/ogamaniuk/google-photos-backup
>
> Install is from the release zip for now (Developer mode → Load unpacked); Chrome Web Store and Edge listings are coming. Happy to answer questions, and I would like to hear where the setup is confusing.

---

## Reddit: r/selfhosted

**Title:**

> Open-source browser extension to pull your whole Google Photos library (originals) into storage you own, no middleman server

**Body:**

> I wanted a full, original-quality copy of my Google Photos library outside Google, without handing my session or photos to someone else's service.
>
> Constraints I ran into:
> - Google closed full-library access in the Photos Library API in March 2025.
> - The download links only work with your Google session cookies; without them you get a sign-in page. A server cannot pull the files on its own.
>
> So it is a Chrome/Edge MV3 extension. It lists the library through the photos.google.com web app's internal requests, downloads originals (`=s0-d-I` for photos; the common `=d` is a re-encoded JPEG), and uploads each file straight to your storage:
>
> - your own AWS S3 bucket (SigV4 signed in the browser, key limited to one bucket), or
> - your own Azure Blob container (container SAS URL), or
> - your own Cloudflare R2 bucket (same S3 API, path-style, region `auto`), or
> - a folder on your machine through a small zero-dependency Node receiver that listens on 127.0.0.1 (developer option for now; point `BACKUP_DIR` at your NAS share or a big drive).
>
> Layout is `<folder>/<YYYY-MM>/<10-char id>_<original name>`, so it is easy to point Immich, PhotoPrism or anything else at afterwards. On every start it lists the destination and skips what is already there, so you can re-run it to pick up new photos.
>
> Numbers on a 51,799-item library: listing 119 s; copying about 8.8 MB/s with 3 parallel downloads, about 98% of it waiting on Google; about 340 GB in roughly 11 hours.
>
> What it is not (yet):
> - No other S3-compatible endpoints (MinIO, Garage, B2). AWS, Azure and R2 only right now. This is the most likely next thing if people want it.
> - No albums, captions or favorites export. Live Photos are still image only.
> - It can break when Google changes the web app.
>
> No backend, no telemetry, MIT: https://github.com/ogamaniuk/google-photos-backup
>
> Feedback welcome, especially from anyone who wants to wire the local receiver into an existing setup.

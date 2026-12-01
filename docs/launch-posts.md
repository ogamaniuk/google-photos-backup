# Launch posts (drafts)

Drafts for Show HN, Product Hunt, X and Reddit (r/googlephotos, r/selfhosted, r/ClaudeCode). Before posting: check every number against
the README, check the links, and replace "coming soon" if the store listings
are live. No fake quotes, no invented user counts, no claims about why Google
does anything.

Repo: https://github.com/ogamaniuk/google-photos-backup

---

## Show HN

### Before posting

1. **Publish the release first.** The post says "install from the release
   zip", and there is no release yet. From the repo:
   `git tag v0.6.0 && git push personal v0.6.0`, then
   `gh release create v0.6.0 dist/photos-backup-extension-0.6.0.zip -R ogamaniuk/google-photos-backup --title "0.6.0"`
   with the 0.6.0 CHANGELOG entry as the notes.
2. Install that zip with Load unpacked in a clean browser profile and run a
   few hundred items to a bucket, so the first person to try it does too.
3. If the Chrome Web Store or Edge listing is live, replace the install line
   in the text below with the store link.
4. Post Tuesday to Thursday, about 8 to 10 am US Pacific, from your own HN
   account, and keep the next 3 to 4 hours free to answer comments.
5. Never ask anyone to upvote or share the HN link for votes; HN detects it
   and buries the post.

### Title

Under 80 characters. Pick one:

> Show HN: Back up your whole Google Photos library to your own S3, Azure or R2

> Show HN: Copy your Google Photos originals to your own S3, Azure or R2 bucket

**URL:** https://github.com/ogamaniuk/google-photos-backup

### Text

Paste into the text box together with the URL.

> I built an open-source Chrome/Edge extension that copies a whole Google Photos library, as original files, into storage you own: an S3 bucket, an Azure Blob container or a Cloudflare R2 bucket. You paste your own keys, and each file goes straight from the browser to your bucket. There is no server in between and no analytics. MIT licensed, plain JavaScript, no build step.
>
> Why: after the recent reports of people locked out of their Google accounts and losing Photos and Gmail overnight, I wanted a second copy of 22 years of photos that doesn't depend on one account.
>
> Why an extension: since March 2025 the Photos Library API only gives apps the items they uploaded themselves, so whole-library tools built on it stopped working. The extension uses the same internal requests the photos.google.com web app makes, with your signed-in session. The download links only work with your Google cookies (without them you get a sign-in page), so the copying has to happen in the browser, not on a server. The honest downside: it can break whenever Google changes the web app.
>
> Things that took a while to find:
>
> - The well-known `=d` download suffix gives you a re-encoded JPEG, smaller than the original. `=s0-d-I` returns the original; spot checks matched the size Google records for the original byte for byte. Videos come through `=dv` and matched exactly.
> - Google gives no item count, so before scanning it estimates the library size by bisecting for the oldest item and sampling density at 12 points in time. It lands within about 5% in about 3 seconds.
> - S3 and R2 requests are signed in the browser (SigV4 with WebCrypto). Azure uses a container SAS URL.
> - Each destination has a storage-class picker down to Glacier Deep Archive or Azure Archive. Azure Archive only works on LRS/GRS/RA-GRS accounts, so the connection test checks the account first, and an archived blob can't be overwritten, so a re-upload that hits one counts as already saved.
>
> Numbers from my library (51,799 items, 2004 to 2026, home connection): listing the whole library took 119 s. Copying with 3 parallel downloads ran at about 8.8 MB/s, 3.6 photos/s; about 98% of the time is the download from Google. The whole library is about 340 GB, roughly 11 hours at that rate. Stored, that is about $0.34 a month in Glacier Deep Archive, $5 in R2 or $7.80 in S3 Standard. The catch with archive classes: a restore takes 12 to 48 hours, and pulling everything back out of AWS costs tens of dollars in transfer fees. R2 has no transfer fee.
>
> It resumes after you close the browser (progress in IndexedDB), lists the bucket and skips what is already there, and pauses with a plain reason if uploads keep failing or the keys are refused. There is a Gentle mode (one at a time, at most 1,500 an hour) for people who want it to look as much like normal use as possible.
>
> Limits: files over about 2 GB may fail; Live Photos are still image only; albums, captions and favorites are not exported yet; edits after backup are not re-copied. It is not affiliated with Google, and Google's terms discourage automated access, so use it on your own account and at your own judgement.
>
> Install is from the release zip for now (Developer mode, Load unpacked); Chrome Web Store and Edge Add-ons listings are coming soon. I'd like to hear where setup is confusing, and whether people want B2, MinIO or Firefox next.

### Answers to likely questions

Short and factual; link the README section instead of pasting it.

**"Why not Google Takeout?"**
Takeout is the official export and worth using. It hands you zip files to
download and unpack, and every new export starts over. This copies file by
file into your bucket, resumes, and skips what's already there, so re-running
it later picks up only new photos. Using both is fine.

**"rclone / gphotos-sync / the API?"**
They use the Photos Library API. Since March 2025 that API only returns items
the app itself uploaded, so it can't read an existing library. That change is
the reason this is a browser extension.

**"Won't automated access get my account banned, the very thing you're
protecting against?"**
Fair point, and there's no guarantee either way. It makes the same requests
the web app makes when you scroll and open photos, only for your own account,
and Gentle mode caps it at 1,500 items an hour. If you want to be careful,
use Gentle and let it run over a few days.

**"What permissions does it ask for, and why?"**
photos.google.com and the googleusercontent domains to list and download;
amazonaws.com, blob.core.windows.net and r2.cloudflarestorage.com to upload;
127.0.0.1 for the optional local receiver; `tabs` to find the open Google
Photos tab and send the listing requests through it; `storage` and
`unlimitedStorage` for progress. No other sites, no remote code.

**"Where are my keys stored?"**
In the extension's local storage in your browser profile, not encrypted at
rest, sent only to your storage provider. Use a key that can reach one bucket;
the setup guides show how, and SECURITY.md says what that key can do (an R2
"Object Read & Write" token can also delete in its bucket; Cloudflare has no
upload-only permission).

**"Why should I trust an extension with my Google session?"**
You shouldn't have to take my word: it's about a dozen plain JS files with no
build step and no dependencies, and the release zip is that folder. Network
access is limited to the hosts above by the manifest.

**"Does it keep EXIF / location?"**
Yes, because it saves the original file Google stores. Google-side metadata
(albums, captions, favorites, edits made in Photos) isn't exported yet.

**"Firefox / Safari?"**
Not yet. Chrome and Edge only.

**"Immich / PhotoPrism?"**
The layout is `<folder>/<YYYY-MM>/<id>_<original name>`, so you can point
them at a synced copy of the bucket or use the local-folder receiver.

---

## Product Hunt

### Before launching

1. Done 2026-12-01: release v0.6.0 is live at
   https://github.com/ogamaniuk/google-photos-backup/releases/tag/v0.6.0
2. **Wait for the Chrome Web Store listing.** Product Hunt visitors are
   mostly not developers, and "Developer mode, Load unpacked" loses most of
   them. The draft is saved unscheduled until the store link works (decided
   2026-12-01). Launch HN first.
3. Done 2026-12-01: the video is on YouTube, unlisted on the KitCut HQ
   channel, https://youtu.be/gZX0UwQ36y0, and attached to the draft at
   https://www.producthunt.com/posts/new/PDCI466G4FIKCYVXBSAL57JRQFDAT6AWC7
4. Schedule the launch for 12:01 am US Pacific, Tuesday to Thursday. The
   Product Hunt day runs midnight to midnight Pacific.
5. Post the maker comment below as soon as it goes live, and answer every
   comment that day.
6. When you share it, ask people to look and leave feedback, never to upvote.
   Product Hunt penalises launches that ask for votes.

### Fields

**Name** (31 characters):

> Photos Backup for Google Photos

**Tagline** (60 max). Pick one:

> Back up all of Google Photos to your own S3, Azure or R2

> Your whole Google Photos library, copied to storage you own

**Description** (260 max; this is 243):

> A free, open-source Chrome/Edge extension that copies your whole Google Photos library, as original files, to your own AWS S3, Azure or Cloudflare R2 storage. Your keys; files go straight from your browser to your bucket. No server in between.

**Links:** https://github.com/ogamaniuk/google-photos-backup, plus the Chrome
Web Store and Edge Add-ons links once they are live.

**Topics:** Chrome Extensions, Open Source, Privacy. Alternates: Photography,
Developer Tools.

**Pricing:** Free.

**Thumbnail** (240×240): `docs/store/producthunt/thumbnail-240.png`

**Gallery** (1270×760, in this order). Real screenshots with callouts on
top, no made-up screens:

1. `docs/store/producthunt/1-overview.png`: the live run of 51,799 items; callouts on the item count and "Back up to"
2. `docs/store/producthunt/2-by-date.png`: the month grid; callout on the months already copied
3. The video (YouTube link)
4. `docs/store/producthunt/3-setup-aws.png`: paste box and the 5-minute guide
5. `docs/store/producthunt/4-storage-class.png`: storage class and its cost line
6. `docs/store/producthunt/5-setup-azure.png`: Deploy to Azure button

Images 1 and 2 and the video come from a real run on the author's library.
The Google account address in them is replaced with "you@gmail.com".
Images 4 to 6 are the store screenshots (demo data).

### Maker's first comment

> Hi everyone! I made Photos Backup after the recent reports of people locked out of their Google accounts and losing their photos overnight. I have 22 years of photos in one Google account, and I wanted a second copy that doesn't depend on it.
>
> What it does:
>
> - Copies every photo and video as the original file, not the smaller re-encoded copy the usual download link gives you.
> - Saves to storage you own: your own AWS S3 bucket, Azure container, Cloudflare R2 bucket, or a folder on your PC.
> - Lets you pick a storage class and shows the monthly cost first. My 340 GB library comes to about $0.34 a month in Glacier Deep Archive.
> - Resumes after you close the browser and skips what's already backed up, so you can run it again later for new photos.
> - Shows month by month what's done.
>
> What it doesn't have: an account with us, a server, analytics. Your keys stay in your browser and the files go straight to your bucket. It's MIT licensed, so you can read every line.
>
> Honest limits: Google closed whole-library access in its Photos API in March 2025, so the extension uses the Google Photos website's own requests, and it can break when Google changes the site. Albums, captions and the motion part of Live Photos aren't copied yet. It isn't affiliated with Google.
>
> I'd love to hear where setup trips you up, and which storage you'd want next: Backblaze B2, MinIO, something else?

For questions in the comments, reuse the short answers in the Show HN
section above (Takeout, rclone, account risk, permissions, keys, EXIF).

### Video

`dist/photos-backup-launch.mp4`: 1920×1080, 30 fps, 35 s, H.264, no audio,
4.2 MB. It is the screen recording of 2026-12-01 08:31, full frame, with
yellow sticker callouts, red boxes and arrows drawn on top
(`tools/launch-video/`, rendered on kc-local):

| Time | Recording | Callouts |
|---|---|---|
| 0–6 s | Overview during a real run | "Back up your whole Google Photos library"; "51,799 photos and videos, 2004 to 2026"; "Original files, not compressed copies" |
| 6–14 s | Custom switched to Normal (1.5× speed) | "Gentle, Normal or Fast: you pick the pace"; "Speed up, time left down" |
| 14–24 s | By date view, scrolling back to 2004 | "Every month from 2004 to today"; "Backed-up months turn green" |
| 24–31 s | Overview again | "Your own S3, Azure, R2 or a folder. Your keys."; "Straight from your browser to your bucket. No server in between, no tracking." |
| 31–35 s | Last frame held, dimmed | "Free and open source (MIT)" and the GitHub link |

Edits: browser tabs, address bar and Edge's "started debugging" bar are
cropped off; the Google account address is tracked frame by frame and
replaced with "you@gmail.com" (`track.py`).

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

---

## Reddit: r/ClaudeCode

The angle here is how it was built, not the product. Check the subreddit's
self-promotion rules before posting; post from your own account and answer
comments.

**Title:**

> Built and shipped an open-source Google Photos backup extension in about a day with Claude Code: what it did, and where I had to step in

**Body:**

> After the recent stories of people getting locked out of their Google accounts, I wanted a full copy of my Photos library (52k items, 22 years) somewhere I control. Google closed whole-library access in the Photos API in March 2025, so it had to be a browser extension that uses the web app's own requests. I built it with Claude Code, from the first proof of concept to the GitHub release, in about a day (first commit Nov 30 afternoon, v0.6.0 released Dec 1).
>
> The result: a Chrome/Edge extension that copies original files to your own S3, Azure or Cloudflare R2 bucket, with your own keys and no server in between. About 3,600 lines of plain JS, MIT: https://github.com/ogamaniuk/google-photos-backup
>
> What Claude Code did that I didn't expect it to handle well:
>
> - **Found the original-file trick by measuring, not guessing.** The well-known `=d` download suffix gives a re-encoded JPEG. It compared downloaded sizes with the sizes Google records and found that `=s0-d-I` returns the original byte for byte.
> - **Tested the UI itself.** It wrote a tiny Chrome DevTools Protocol driver (`tools/cdp.mjs`), launched a separate Edge profile with the unpacked extension, clicked through the dashboard, and took screenshots after each change. Those screenshots became the store images.
> - **Checked its own crypto.** S3 and R2 requests are signed in the browser with SigV4. It compared its signatures against the official AWS SDK for every case (storage-class headers, R2 path-style, region `auto`) before trusting them.
> - **Did real uploads, then cleaned up.** For each provider it made a key limited to one test bucket, uploaded a file in every storage class (Glacier Deep Archive, Azure Archive, R2 Infrequent Access), checked the class each file actually landed in, then deleted the keys. It found two Azure quirks that way: Archive only works on LRS/GRS accounts, and an archived blob can't be overwritten.
> - **Edited the launch video.** It cut my screen recording on my home server with ffmpeg and tracked my Gmail address frame by frame (it moves when the page scrolls) to replace it with "you@gmail.com".
>
> Where I had to step in:
>
> - **Taste.** Its first launch video and Product Hunt images had blue title cards and framed screenshots. I said they were cringe. It rebuilt both from the raw recording and screenshots with callouts on top, which is what I should have asked for at the start.
> - **Ambiguity.** "Set the GitHub logo" got my GitHub avatar first. It also refused to use GitHub's actual logo as my product logo, which was the right call.
> - **Secrets.** It never typed passwords or keys into web pages. For Cloudflare I pointed it at an API token in another project's `.env`; it used that only to create a token scoped to one test bucket, and deleted that token after the test.
> - **Anything public.** It drafted the GitHub release, the Show HN post and the Product Hunt page, but asked before publishing each.
>
> What worked best for me: giving it a way to check its own work (a test browser profile it could drive, real buckets with throwaway keys) instead of reviewing every diff myself.
>
> Happy to answer questions about the setup, or about the extension itself.


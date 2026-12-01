# Testing Photos Backup (test build)

Thanks for helping. This browser extension copies the **original** photos and
videos from your Google Photos to storage **you own**: an Amazon S3 bucket or an
Azure storage container. It uses your own keys; nothing goes through our servers.

Time needed: about 10 minutes to set up, then let it run.

## 1. Install (Chrome or Edge)

1. Unzip `photos-backup-extension-<version>.zip` somewhere you'll keep it
   (for example `Documents\photos-backup-extension`). Don't delete the folder
   afterwards; the browser loads the extension from it.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Turn on **Developer mode** (top right in Chrome, left sidebar in Edge).
4. Click **Load unpacked** and pick the unzipped folder (the one that contains
   `manifest.json`).
5. Pin the extension (puzzle icon → pin "Google Photos Backup") and click it.
   A dashboard tab opens.

You must be signed in to https://photos.google.com in the same browser. The
account shown at the top right of the dashboard is the one being backed up.

## 2. Choose where to back up

On the right, **Back up to**: pick **AWS S3** or **Azure**, open
**"Where do I find these?"** and follow the steps (links go straight to the
right console pages). Then press **Test connection**. It writes one small test
file (`google-photos/.photos-backup-test.txt`) and must say ✓ before you start.

- **AWS:** you need a bucket, a user with the policy shown in step 3 (the
  extension fills in your bucket name; press *Copy policy*), and that user's
  access key. The region is detected automatically.
- **Azure:** you need a container and its **Blob SAS URL** with Read, Add,
  Create, Write and List permissions, expiring in a year.

Keys are stored only in this browser profile and sent only to AWS or Azure.
Please use a key that can reach only that one bucket or container.

## 3. Run it

1. Press **Start backup**. It first estimates your library size (a few
   seconds), scans it (about 2 minutes per 50,000 items), then copies newest
   first.
2. Keep the tab open; it can be in the background. If the computer sleeps or
   you close the tab, press **Resume** later: finished items are never copied
   twice (it also checks your bucket for what's already there).
3. **Speed:** *Normal* is fine for most people. *Gentle* (max 1,500 items/hour)
   is the most cautious with Google.
4. The **By date** tab shows month by month what's done and what's left.

## 4. What to send back

- Which browser, and AWS or Azure.
- Anything confusing in the setup steps (this is the main thing we're testing).
- If something fails: a screenshot of the dashboard including the **Activity**
  list. Error lines say what went wrong in plain words.
- Rough numbers once it has run a while: items done, speed, time left.

## Known limits of this test build

- Very large videos (over about 2 GB) may fail; they show under Failed and the rest continues.
- Photos edited in Google Photos after they were backed up are not copied again.
- Deleting something in Google Photos never deletes it from your backup.
- Live Photos: the still image is backed up, not the motion part yet.
- One Google account per browser profile.
- To remove it: `chrome://extensions` → Remove. Your bucket keeps the files.

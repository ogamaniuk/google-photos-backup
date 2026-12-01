# Testing Photos Backup

Thanks for helping. This browser extension copies the **original** photos and
videos from your Google Photos to storage **you own**: an Amazon S3 bucket, an
Azure storage container or a Cloudflare R2 bucket. It uses your own keys; nothing goes through our servers.

Time needed: about 10 minutes to set up, then let it run.

## 1. Install (Chrome or Edge)

1. Unzip `photos-backup-extension-<version>.zip` somewhere you'll keep it
   (for example `Documents\photos-backup-extension`). Don't delete the folder
   afterwards; the browser loads the extension from it.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Turn on **Developer mode** (top right in Chrome, left sidebar in Edge).
4. Click **Load unpacked** and pick the unzipped folder (the one that contains
   `manifest.json`).
5. Pin the extension (puzzle icon → pin **Photos Backup**) and click it.
   A dashboard tab opens.

You must be signed in to https://photos.google.com in the same browser. The
account shown at the top right of the dashboard is the one being backed up.

## 2. Choose where to back up

On the right, **Back up to**: pick **AWS S3**, **Azure** or **R2**.

**The quick way: paste or drop your key.** The box at the top of the card
recognises what you give it, fills in the fields and tests the connection:

- **Azure:** paste the container's **Blob SAS URL**.
- **AWS:** drop the access-key `.csv` file that AWS lets you download when
  you create the key (or click **choose file**, or paste the access key ID and
  secret as text). The `.csv` has the keys but not the bucket name, so the
  box then asks you to type the **Bucket name**; the test runs as soon as
  you do.
- **Cloudflare R2:** after creating the API token, select the part of the page
  with the Access Key ID, Secret Access Key and endpoint, copy it and paste
  it into the box. Then type the **Bucket name**; the test runs as soon as
  you do.

**Don't have storage yet?** Open **"Where do I find these?"** and follow the
steps (links go straight to the right console pages):

- **AWS:** you need a bucket, a user with the policy shown in step 3 (the
  extension fills in your bucket name; press *Copy policy*), and that user's
  access key. The region is detected automatically.
  Full guide: https://github.com/ogamaniuk/google-photos-backup/blob/main/docs/setup-aws.md.
- **Azure:** press **Deploy to Azure**. It opens the Azure portal with a
  template that creates a storage account and a private container. Pick a
  subscription, a new resource group and a region, then **Review + create** →
  **Create**. When it finishes, open **Outputs**, copy **blobSasUrl** and paste
  it into the box. Or set it up by hand: a container and its **Blob SAS URL**
  with Read, Add, Create, Write and List permissions, expiring in a year.
  Full guide: https://github.com/ogamaniuk/google-photos-backup/blob/main/docs/setup-azure.md.
- **Cloudflare R2:** turn on R2, create a bucket (location Automatic, storage
  class Standard), then under **Manage API tokens** create an **Account API
  token** with **Object Read & Write** on that bucket only.
  Full guide: https://github.com/ogamaniuk/google-photos-backup/blob/main/docs/setup-r2.md.

**Storage class.** Under the fields there is a **Storage class** (AWS, R2) or
**Access tier** (Azure) picker. The line under it shows the monthly cost for
your library and how files come back. Leave the default unless you are
testing the classes (see section 5).

You can always fill the fields by hand and press **Test connection**. It writes
one small test file (`google-photos/.photos-backup-test.txt`) and must say ✓
before you start.

Keys are stored only in this browser profile and sent only to AWS, Azure or
Cloudflare R2.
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

- Which browser, and AWS, Azure or R2, with the storage class you picked.
- Which setup you used: the paste/drop box, Deploy to Azure, or the manual
  steps. Did the box recognise your key on the first try?
- Anything confusing in the setup steps (this is the main thing we're testing).
- If something fails: a screenshot of the dashboard including the **Activity**
  list. Error lines say what went wrong in plain words. Please hide your keys
  and SAS URL (anything with `sig=` in it) before sending.
- Rough numbers once it has run a while: items done, speed, time left.

## 5. New in 0.6.0: please try these

Already checked on 2026-11-30 with the extension's own upload code against
real storage: every AWS class (Standard to Glacier Deep Archive) with a
bucket-only IAM key, every Azure tier (Hot, Cool, Cold, Archive, account
default), and R2 Standard and Infrequent Access with a token scoped to one
bucket. Each file was stored in the class picked, the resume listing found
them all with the right sizes, and uploading the same file again worked.
What still needs people is the dashboard end to end on real libraries, and
getting archived files back. Archive classes bill
each file for 90 or 180 days even if you delete it, so test with a few dozen
files: turn off **Include videos** and press **Pause** after a minute.

**Cloudflare R2**

- [ ] Set up from the in-app guide. Does pasting the token page fill in the
      fields and ask for the bucket name?
- [ ] Paste the bucket's S3 API URL instead (endpoint with `/<bucket>` on
      the end). Is the bucket name filled in?
- [ ] Copy a few dozen files. Do they show in the bucket under
      `google-photos/<YYYY-MM>/`? Does **Open in Cloudflare** open the bucket?
- [ ] Wrong Access Key ID, wrong secret, wrong bucket name, and a token for a
      different bucket: is each error clear?
- [ ] **Infrequent Access:** copy a few files. Does Cloudflare show them as
      Infrequent Access?
- [ ] **Forget all progress**, then **Start**: does it skip what is already in
      the bucket?

**AWS S3 archive classes**

- [ ] Pick **Glacier Deep Archive** (or Glacier Flexible Retrieval) and copy a
      few dozen files. In the S3 console, does the **Storage class** column
      show it? Is `.photos-backup-test.txt` still Standard?
- [ ] **Forget all progress**, then **Start**: does it skip the archived files?
- [ ] Restore one file with the steps in
      [docs/setup-aws.md](docs/setup-aws.md#getting-archived-files-back) and
      download it. Is it the original?

**Azure Archive**

- [ ] On an LRS or GRS account, pick **Archive** and copy a few dozen files.
      In the portal, does the **Access tier** column show Archive? Is the
      test file Hot?
- [ ] **Forget all progress**, then **Start**: does it skip the archived
      files (no errors about archived blobs)?
- [ ] On a ZRS or GZRS account, pick **Archive** and press **Test
      connection**. Does it say plainly that the account can't archive?
- [ ] Rehydrate one file with the steps in
      [docs/setup-azure.md](docs/setup-azure.md#getting-archived-files-back)
      and download it.

**Any destination**

- [ ] Pause a backup, change the class, then Resume. Does the Activity list
      say new files will use the new class, and do the counts stay as they
      were?

## Known limits of this build

- Very large videos (over about 2 GB) may fail; they show under Failed and the rest continues.
- Photos edited in Google Photos after they were backed up are not copied again.
- Deleting something in Google Photos never deletes it from your backup.
- Live Photos: the still image is backed up, not the motion part yet.
- Albums, captions and favorites are not exported yet.
- One Google account per backup. A backup refuses to continue if Google Photos
  is signed in to a different account.
- To remove it: `chrome://extensions` → Remove. Your bucket keeps the files.
  When you're done testing, deactivate the AWS key, delete the R2 API token,
  or rotate the Azure storage account key (see the setup guides).

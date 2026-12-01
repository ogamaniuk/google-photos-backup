# Set up Cloudflare R2

About 3 minutes. You need a Cloudflare account. At the end you will have:

- a private R2 bucket for the backup,
- an R2 API token that can reach **only that bucket**,
- the token's keys, pasted into the extension.

The same steps are in the extension: **Back up to** → **R2** →
**Where do I find these?**

R2 uses the same S3 API as AWS. The extension signs each request in your
browser with Signature Version 4, as it does for AWS, and sends it to
`https://<account id>.r2.cloudflarestorage.com`.

## 1. Turn on R2

1. Open [Cloudflare → R2 Object Storage](https://dash.cloudflare.com/?to=/:account/r2/overview)
   and sign in.
2. The first time, Cloudflare asks for a payment method. The first 10 GB a
   month are free.

## 2. Create a bucket

1. Click **Create bucket**.
2. **Bucket name:** any name that is free in your account, for example
   `yourname-photos-backup`. Lowercase letters, numbers and hyphens.
3. **Location:** Automatic.
4. **Default storage class:** Standard. (The extension sets the class for
   each file it uploads. See [Choosing a storage class](#choosing-a-storage-class).)
5. Click **Create bucket**.

Leave public access off. The bucket stays private.

## 3. Create a key for that bucket only

1. Open [R2 → Manage API tokens](https://dash.cloudflare.com/?to=/:account/r2/api-tokens).
2. Click **Create Account API token**.
3. **Permissions:** **Object Read & Write**.
4. **Specify bucket(s):** pick only your backup bucket.
5. Click **Create**.

What the token allows: list, read, write and delete files in that one
bucket. It cannot create or delete buckets, or reach your other buckets. R2
has no token that can write but not delete, so keep the keys private and
delete the token when the backup is done.

## 4. Copy the keys

The next page shows:

- **Access Key ID** (32 characters, letters a to f and numbers),
- **Secret Access Key** (64 characters). It is shown only this once. If you
  lose it, delete the token and create a new one.
- the S3 endpoint, `https://<account id>.r2.cloudflarestorage.com`.

Select that whole part of the page and copy it.

## 5. Paste it into the extension

![R2 setup in the dashboard](img/setup-r2.png)

1. Open the dashboard → **Back up to**.
2. Paste what you copied into the **Paste or drop your key here** box. The
   extension recognises the R2 token page, switches to R2, and fills in the
   **S3 endpoint or account ID**, **Access Key ID** and **Secret Access Key**.

   You can also paste the bucket's S3 API URL
   (`https://<account id>.r2.cloudflarestorage.com/<bucket>`, shown in
   Cloudflare under **R2** → **Account details** → **S3 API**). Then the
   bucket name is filled in too.
3. The token page does not show the bucket name, so the box asks for it. Type
   the **Bucket name**. The connection test runs as soon as you do.

   Or fill all the fields by hand and press **Test connection**. The
   **S3 endpoint or account ID** field takes the full endpoint URL or just
   the 32-character account ID.
4. **Folder** is `google-photos/` unless you change it.
5. Optional: pick a **Storage class**. See
   [Choosing a storage class](#choosing-a-storage-class).

Test connection writes one small file, `google-photos/.photos-backup-test.txt`,
and lists the folder. When it says **Connected**, press **Start backup**.

Files are saved as `<folder><YYYY-MM>/<id>_<original file name>`, the same as
on AWS and Azure. **Open in Cloudflare** opens the bucket in the Cloudflare
dashboard.

### If the test fails

The message says what is wrong. The usual ones:

| Message | What to do |
|---|---|
| Cloudflare doesn't recognise this Access Key ID | Copy the Access Key ID again from the R2 API token page. |
| The Secret Access Key is wrong | Copy it again. If it is lost, delete the token and create a new one. |
| The token works but isn't allowed to use this bucket | Give the token **Object Read & Write** on this bucket, or create a new token for it. |
| Cloudflare refused the key | Check the Access Key ID and Secret Access Key. |
| There is no bucket with this name in this Cloudflare account | Check the spelling, and that the endpoint is for the same account as the bucket. |
| That isn't a valid bucket name | Copy the bucket name from the R2 overview page. |
| Can't reach … check the account ID in the endpoint | The account ID in the endpoint is wrong. Copy it again from **R2** → **Account details** → **S3 API**. |
| This computer's clock is off | Set your computer's clock to the correct time. |

## Choosing a storage class

Under the fields there is a **Storage class** picker. The line under it shows
what your library would cost a month in that class and how files come back.

| Class | About $/TB a month | Min. days | Getting files back |
|---|---|---|---|
| Standard (default) | 15 | none | Right away, no download fees, first 10 GB a month free |
| Infrequent Access | 10 | 30 | Right away, $0.01 per GB read |

R2 has no archive class. For the cheapest just-in-case copy, see AWS Glacier
Deep Archive or Azure Archive in the
[README](../README.md#storage-classes-and-archive).

- Changing the class only affects files uploaded afterwards. Files already
  copied keep their class, and progress is not reset.
- The connection-test file is always written as Standard.

## Revoke access afterwards

The token keeps working until you delete it. When the backup is finished:

1. Open [R2 → Manage API tokens](https://dash.cloudflare.com/?to=/:account/r2/api-tokens).
2. Find the token you created and delete it.

Your files stay in the bucket. To run the backup again later (to pick up new
photos), create a new token for the bucket and paste it in. The extension
skips what is already in the bucket.

If you think a key has leaked, delete the token at once and create a new one.

## Cost

Cloudflare charges you directly. You pay for:

- **Storage,** per GB per month. A library of about 52,000 items was about
  340 GB. The first 10 GB a month are free.
- **Operations:** one write per file, plus list requests on every Start and
  Resume. Standard includes a free monthly allowance.
- **Reading files back:** no egress (download) fees. Infrequent Access charges
  per GB read.

Check current pricing on the
[R2 pricing page](https://developers.cloudflare.com/r2/pricing/) before you
choose.

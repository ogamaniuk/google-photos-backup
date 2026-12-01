# Set up AWS S3

About 5 minutes. You need an AWS account. At the end you will have:

- a private S3 bucket for the backup,
- an IAM user that can reach **only that bucket**,
- an access key for that user, pasted into the extension.

The same steps are in the extension: **Back up to** → **AWS S3** →
**Where do I find these?**

![AWS setup inside the extension](img/setup-aws.png)

## 1. Create a bucket

1. Open [S3 → Create bucket](https://s3.console.aws.amazon.com/s3/bucket/create).
2. **Bucket name:** any name that is free, for example
   `yourname-photos-backup`. Lowercase letters, numbers and hyphens.
3. **AWS Region:** one near you. The extension finds the region by itself
   later, so you do not need to remember it.
4. Leave **Block all public access** turned on.
5. Optional but recommended: turn on **Bucket Versioning**. Then a file that
   is overwritten by mistake keeps its earlier version.
6. Click **Create bucket**.

## 2. Create a user just for backups

1. Open [IAM → Create user](https://console.aws.amazon.com/iam/home#/users/create).
2. **User name:** `photos-backup`.
3. Leave **Provide user access to the AWS Management Console** unticked.
4. Click **Next**. On **Set permissions**, do not add anything. Click **Next**,
   then **Create user**.

## 3. Let it use only this bucket

1. Open the user you just created → **Permissions** tab → **Add permissions**
   → **Create inline policy**.
2. Switch to **JSON** and replace everything with the policy below. The
   extension shows the same policy with your bucket name already filled in
   (type the bucket name in the extension first), and a **Copy policy** button.

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:ListBucket", "s3:GetBucketLocation"],
         "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME"
       },
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:GetObject"],
         "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME/*"
       }
     ]
   }
   ```

3. Click **Next**, give the policy a name (for example
   `photos-backup-bucket-only`), then **Create policy**.

What the policy allows: list the bucket and find its region; write and read
files inside it. It cannot delete files, touch other buckets, or do anything
else in your account.

## 4. Create the access key

1. On the same user, open **Security credentials** → **Access keys** →
   **Create access key**.
2. Use case: **Application running outside AWS**. Click **Next**, then
   **Create access key**.
3. On **Retrieve access keys**, click **Download .csv file**. The secret is
   shown only this once. If you lose it, delete the key and create a new one.

Keep the `.csv` file private. Delete it once the extension is set up.

## 5. Paste it into the extension

1. Open the dashboard → **Back up to**.
2. **Drop the `.csv` file** onto the **Paste or drop your key here** box (or
   click **choose file**). The extension recognises it, switches to AWS S3,
   and fills in the **Access key ID** and **Secret access key**.

   You can also paste the access key ID and the secret into the box as text.
   If the text also contains `s3://your-bucket` or the bucket's ARN, the
   bucket name is filled in too.
3. The `.csv` file has the keys but not the bucket name, so the box asks for
   it. Type the **Bucket name**. The connection test runs as soon as you do.

   Or fill all the fields by hand: **Bucket name**, **Access key ID** (starts
   with `AKIA`) and **Secret access key**, then press **Test connection**.
4. **Region** is found automatically. **Folder** is `google-photos/` unless you
   change it.

Test connection writes one small file, `google-photos/.photos-backup-test.txt`,
and lists the folder. When it says **Connected**, press **Start backup**.

### If the test fails

The message says what is wrong. The usual ones:

| Message | What to do |
|---|---|
| AWS doesn't recognise this Access key ID | Copy the key ID again, completely. |
| The Secret access key is wrong | Copy it again. If it is lost, create a new key. |
| The key works but isn't allowed to use this bucket | Add the policy from step 3, with the right bucket name. |
| There is no bucket with this name | Check the spelling. |
| This computer's clock is off | Set your computer's clock to the correct time. |

## Revoke access afterwards

The key keeps working until you turn it off. When the backup is finished:

1. Open [IAM → Users](https://console.aws.amazon.com/iam/home#/users) →
   `photos-backup` → **Security credentials** → **Access keys**.
2. **Actions** → **Deactivate** (you can turn it back on later), or
   **Delete**.

To run the backup again later (to pick up new photos), reactivate the key or
create a new one and paste it in. The extension skips what is already in the
bucket.

If you think a key has leaked, delete it at once and create a new one.

## Cost

AWS charges you directly. You pay for:

- **Storage,** per GB per month. A library of about 52,000 items was about
  340 GB.
- **Requests:** one upload per file, plus list requests on every Start and
  Resume.
- **Data transfer out,** if you download your files from AWS later.

Cheaper storage classes exist for data you rarely read (for example
S3 Standard-IA or the Glacier classes, set with a lifecycle rule on the
bucket). They have minimum storage periods and retrieval charges. Check
current pricing on the
[Amazon S3 pricing page](https://aws.amazon.com/s3/pricing/) before you
choose. Setting a billing alert in your AWS account is a good idea.

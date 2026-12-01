# Security

## Reporting a vulnerability

Please report security problems privately through GitHub:
**Security** tab → **Report a vulnerability**
(https://github.com/ogamaniuk/google-photos-backup/security/advisories/new).

Do not open a public issue for a security problem. Include what you found, how
to reproduce it, and which version you tested (shown on the browser's
extensions page). You will get an answer as soon as possible. Fixes are
released as a new version and noted in [CHANGELOG.md](CHANGELOG.md).

Supported versions: the latest release only.

## How the extension handles keys

- Your AWS access key and secret, your Cloudflare R2 Access Key ID and
  Secret Access Key, or your Azure SAS URL, are stored in the extension's
  local storage in your browser profile (`chrome.storage.local`).
- They are sent only to AWS (`*.amazonaws.com`), Azure
  (`*.blob.core.windows.net`) or your R2 endpoint
  (`<account id>.r2.cloudflarestorage.com`), over HTTPS, to upload and list
  your files.
- AWS and R2 requests are signed in the browser with Signature Version 4. The
  secret itself is never sent.
- The keys are **not encrypted at rest**. A browser extension has nowhere safe
  to keep a secret that it must use without asking you every time.

## Advice for your keys

Give the extension the smallest key that works, and plan to revoke it.

**AWS**

- Create a separate IAM user just for this backup, with no console access.
- Attach only the bucket policy the extension shows you. It allows listing
  the bucket and reading and writing objects in that one bucket, nothing else:

  ```json
  {
    "Version": "2012-10-17",
    "Statement": [
      { "Effect": "Allow", "Action": ["s3:ListBucket", "s3:GetBucketLocation"], "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME" },
      { "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"], "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME/*" }
    ]
  }
  ```

  Note that `s3:PutObject` can also overwrite an existing object. To protect
  your backup against a leaked key, turn on **Bucket Versioning** so an
  overwritten file keeps its earlier version.
- Never use your AWS root account's keys or an administrator's keys.
- Deactivate or delete the access key when the backup is finished, and create
  a new one when you need it again. See [docs/setup-aws.md](docs/setup-aws.md).

**Azure**

- Use a SAS URL for **one container**, not an account-wide SAS and not the
  storage account key.
- Give it only Read, Add, Create, Write and List. No Delete.
- Give it an expiry date. A year is enough for most libraries. The dashboard
  warns when it expires within 14 days.
- To revoke a SAS URL early, rotate the storage account key that signed it.
  See [docs/setup-azure.md](docs/setup-azure.md).

**Cloudflare R2**

- Create an R2 API token just for this backup: **Object Read & Write**,
  limited to the one backup bucket under **Specify bucket(s)**. Not an Admin
  token, and not one for all buckets.
- As with S3, that token can overwrite files in the bucket, and it can also
  delete them; R2 has no narrower write permission. R2's bucket lock rules can
  stop files under a prefix from being overwritten or deleted for a set time.
  The extension has not been tested with them, and Test connection rewrites
  its test file in the backup folder, so a rule over the whole folder may make
  the test fail.
- Delete the token when the backup is finished, and create a new one when you
  need it again. See [docs/setup-r2.md](docs/setup-r2.md).

## Threat notes

- **Your browser profile holds the keys.** Anyone who can use your browser
  profile, or copy its files, can read them. So can malware running as you.
  Do not set this up on a shared or untrusted computer.
- **Other extensions** cannot read this extension's storage. A compromised
  copy of this extension could. Install it only from the official store
  listings or from this repository's releases.
- **The extension uses your Google session.** It can read anything in your
  Google Photos library, as you can. It only sends files to the destination
  you configure.
- **The local receiver** (`receiver/server.mjs`, a developer option) listens
  only on `127.0.0.1`. It refuses requests that come from web pages: it only
  accepts requests from browser extensions (`chrome-extension://` or
  `moz-extension://` origins) and from local tools that send no origin, such as
  `curl`. That also means any other extension you have installed, or any
  program running on your computer, can talk to it while it runs. Run it only
  while a backup is running. It is a development tool, not a hardened server.
- **Google's internal endpoints** are not a public API. The extension treats
  everything it gets back from Google as data and never runs code from it.

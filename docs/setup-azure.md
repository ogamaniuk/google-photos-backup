# Set up Azure Blob Storage

About 5 minutes. You need an Azure subscription. At the end you will have:

- a storage account with a **private** container for the backup,
- a **Blob SAS URL** for that one container, pasted into the extension.

There are two ways. The template is quicker; the manual way shows every
setting. Both are also in the extension: **Back up to** → **Azure** →
**Where do I find this?**

![Azure setup inside the extension](img/setup.png)

## Option A: Deploy to Azure (template)

[![Deploy to Azure](https://aka.ms/deploytoazurebutton)](https://portal.azure.com/#create/Microsoft.Template/uri/https%3A%2F%2Fraw.githubusercontent.com%2Fogamaniuk%2Fgoogle-photos-backup%2Fmain%2Fdeploy%2Fazure.json)

The button opens the Azure portal with the template from
[`deploy/azure.json`](../deploy/azure.json). You can read it first. It creates:

- a storage account (StorageV2, HTTPS only, TLS 1.2 or later, public blob
  access off),
- a private container named `photos-backup`,
- a SAS URL for that container with Read, Add, Create, Write and List, valid
  for one year.

Steps:

1. Click **Deploy to Azure**, above or in the extension (**Back up to** →
   **Azure** → **Where do I find this?** → **Quickest**), and sign in.
2. **Subscription:** pick yours.
3. **Resource group:** **Create new**, for example `photos-backup`.
4. **Region:** one near you.
5. The other fields have sensible defaults; you can leave them:
   - **Storage Account Name:** generated and unique. Change it if you want
     (3 to 24 lowercase letters and numbers, unique across Azure).
   - **Redundancy:** `Standard_LRS` (cheapest, one region). `Standard_GRS`
     keeps a second copy in another region and costs more.
   - **Access Tier:** `Cool` (cheaper to store, dearer to read back; a backup
     is mostly written once). `Hot` is the other choice.
   - **Container Name:** `photos-backup`.
   - **Sas Valid Until:** one year from now.
6. Click **Review + create**, then **Create**. It takes about a minute.
7. When it says **Your deployment is complete**, open **Outputs** in the left
   menu of the deployment.
8. Copy **blobSasUrl** (the whole line).
9. In the extension: **Back up to** → paste it into the **Paste or drop your
   key here** box. The extension recognises it, switches to Azure, fills in
   the field and tests the connection.

## Option B: Set it up by hand

### 1. Storage account

1. Open [Create a storage account](https://portal.azure.com/#create/Microsoft.StorageAccount),
   or use one you already have.
2. **Resource group:** create one, for example `photos-backup`.
3. **Storage account name:** any free name, 3 to 24 lowercase letters and
   numbers.
4. **Region:** one near you.
5. **Performance:** Standard.
6. **Redundancy:** Locally-redundant storage (LRS) is the cheapest. Choose a
   geo-redundant option if you want a copy in a second region. To use the
   Archive tier, pick LRS, GRS or RA-GRS (zone-redundant options cannot
   archive).
7. Optional: on **Advanced**, set **Access tier** to **Cool**. It costs less to
   store and more to read back.
8. **Review + create** → **Create**.

### 2. Container

1. Open the storage account → **Data storage** → **Containers** →
   **+ Container**.
2. **Name:** `photos-backup`.
3. **Anonymous access level:** Private (no anonymous access).
4. **Create**.

### 3. SAS URL

1. Click the container → **Settings** → **Shared access tokens**.
2. **Signing method:** Account key.
3. **Permissions:** tick **Read, Add, Create, Write, List**. Leave Delete
   unticked.
4. **Expiry:** a year from today. A full backup can take a day or more on
   Gentle, and you may want to run it again later for new photos.
5. **Allowed protocols:** HTTPS only.
6. Click **Generate SAS token and URL**.
7. Copy the **Blob SAS URL** (the second box). It looks like
   `https://<account>.blob.core.windows.net/photos-backup?sv=…&sig=…`.

If generating fails with "key based authentication is not permitted": open the
storage account → **Settings** → **Configuration**, set **Allow storage
account key access** to **Enabled**, save, and try again.

### 4. Paste it into the extension

1. Open the dashboard → **Back up to**.
2. Paste the URL into the **Paste or drop your key here** box. The extension
   recognises it as an Azure Blob SAS URL, switches to Azure, fills in the
   field and tests the connection. If you pasted the plain container URL
   (no `sig=` part), it says so.

   Or pick **Azure**, paste it into the **Blob SAS URL** field and press
   **Test connection**.
3. **Folder** is `google-photos/` unless you change it.
4. Optional: pick an **Access tier**. See
   [Choosing an access tier](#choosing-an-access-tier).

Test connection writes one small file, `google-photos/.photos-backup-test.txt`,
and lists the folder. When it says **Connected**, press **Start backup**.

### If the test fails

| Message | What to do |
|---|---|
| This URL has no SAS token | You copied the plain container URL. Copy the **Blob SAS URL**. |
| This SAS URL is missing … permission | Generate a new one with Read, Add, Create, Write and List. |
| This SAS URL expired | Generate a new one with a later expiry. |
| Azure rejected the SAS URL | Copy the whole Blob SAS URL again. |
| This SAS URL is not for a container | Generate it from the container's **Shared access tokens**, not the account's. |
| Azure refused the request | The storage account may block public network access or your IP. Check **Networking**. |
| This storage account is … which can't use the Archive tier | Pick Cold, or use a storage account with LRS, GRS or RA-GRS redundancy. |

## Choosing an access tier

Under the fields there is an **Access tier** picker. The line under it shows
what your library would cost a month in that tier, how files come back, and
the minimum days each file is billed for.

The default is **Account default**: each file gets the storage account's own
tier. The Deploy to Azure template sets the account to Cool.

| Tier | About $/TB a month | Min. days | Getting files back |
|---|---|---|---|
| Hot | 18 | none | Right away |
| Cool | 10 | 30 | Right away, fee per GB read |
| Cold | 4.50 | 90 | Right away, fee per GB read |
| Archive | 1 | 180 | Rehydrate first: up to 15 hours (under 1 hour at high priority) |

Prices are approximate East US list prices with LRS redundancy. Check the
[Azure Blob Storage pricing page](https://azure.microsoft.com/pricing/details/storage/blobs/)
for your region and redundancy.

- For a just-in-case copy you hope never to need, **Archive** is the
  cheapest. Getting files back takes hours and costs extra.
- **Archive works only on storage accounts with LRS, GRS or RA-GRS
  redundancy.** Not ZRS, GZRS or RA-GZRS, and not premium accounts.
  **Test connection** checks the account and says so plainly. The template's
  default, `Standard_LRS`, works.
- A file deleted or moved to another tier before its minimum days is still
  billed for the rest of them.
- The same SAS permissions work for every tier (Read, Add, Create, Write,
  List).
- An archived file cannot be overwritten. If the extension finds one with the
  same name, it counts it as already backed up.
- Changing the tier only affects files uploaded afterwards. Files already
  copied keep their tier, and progress is not reset. To move files already in
  the container, use **Lifecycle management** on the storage account.
- Resume and "already backed up" work with every tier: listing works on
  archived files too.
- When a tier is picked, the connection-test file is written as Hot, so
  testing again never pays an archive minimum.

## Getting archived files back

Files in Hot, Cool and Cold download like any other file. Files in
**Archive** must be rehydrated first: you change their tier to Hot or Cool,
wait, then download.

In the Azure portal:

1. Open the storage account → **Containers** → your container, and select the
   files.
2. **Change tier** → **Hot** or **Cool**.
3. **Rehydrate priority:** **Standard** (up to 15 hours) or **High** (usually
   under 1 hour, costs more). Click **Save**.
4. Wait until the files' tier shows Hot or Cool, then download them.

With the Azure CLI, one file at a time:

```
az storage blob set-tier --account-name ACCOUNT --container-name photos-backup --name google-photos/2024-07/FILE --tier Hot --rehydrate-priority Standard
```

Rehydration and downloads cost money (per GB read and per operation, plus
data transfer out), and moving a file out of Archive before 180 days is billed
as if it stayed. Check the
[Azure Blob Storage pricing page](https://azure.microsoft.com/pricing/details/storage/blobs/)
first.

## Revoke access afterwards

A SAS URL works until it expires. To stop it earlier, rotate the storage
account key that signed it:

1. Open the storage account → **Security + networking** → **Access keys**.
2. Click **Rotate key** for **key1** (the portal and the template sign with
   key1 by default). To be sure, rotate **key2** as well.

Every SAS URL signed with that key stops working at once. Your files stay in
the container. To run the backup again later, generate a new SAS URL and paste
it in; the extension skips what is already in the container.

If you no longer want the backup in Azure at all, delete the resource group.
That deletes the storage account and **all files in it**.

## Cost

Azure charges you directly. You pay for:

- **Storage,** per GB per month. A library of about 52,000 items was about
  340 GB. The price depends on region, redundancy (LRS, GRS) and access tier
  (Hot, Cool, Cold, Archive).
- **Operations:** one write per file, plus list operations on every Start and
  Resume.
- **Data transfer out,** if you download your files from Azure later.

The cheaper tiers have minimum storage periods and higher read charges. See
[Choosing an access tier](#choosing-an-access-tier). Check current pricing on
the
[Azure Blob Storage pricing page](https://azure.microsoft.com/pricing/details/storage/blobs/)
before you choose. Setting a budget alert in Azure Cost Management is a good
idea.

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
   geo-redundant option if you want a copy in a second region.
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
  (Hot, Cool).
- **Operations:** one write per file, plus list operations on every Start and
  Resume.
- **Data transfer out,** if you download your files from Azure later.

The Cool tier has a minimum storage period and higher read charges. Check
current pricing on the
[Azure Blob Storage pricing page](https://azure.microsoft.com/pricing/details/storage/blobs/)
before you choose. Setting a budget alert in Azure Cost Management is a good
idea.

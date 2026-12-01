# Launch checklist (v0.6.0)

Work through it top to bottom. Each step says how to check it is done.

## 1. Code and package

- [ ] All features in [CHANGELOG.md](../CHANGELOG.md) under 0.6.0 are merged,
      including the paste/drop box and the Deploy to Azure button.
- [ ] `extension/manifest.json` (check, these are in the working copy):
  - [ ] `version` is `0.6.0`.
  - [ ] `name` is "Photos Backup for Google Photos" (does not start with
        "Google", no "(POC)"); `action.default_title` is "Photos Backup".
  - [ ] `description` is 132 characters or less.
  - [ ] `icons` (16, 32, 48, 128) point to files in `extension/icons/`, and
        the icon uses no Google logo.
  - [ ] `permissions` and `host_permissions` match the justifications in
        [store-listing.md](store-listing.md). Remove any that are no longer
        used.
- [ ] No debug-only code in the package: `tools/pack.ps1` and the release
      workflow leave out `*-preview.html`. Check the zip contents
      (`extension/` files, `icons/`, `TESTING.md`).
- [ ] The Deploy to Azure link in the extension points to
      `https://raw.githubusercontent.com/ogamaniuk/google-photos-backup/main/deploy/azure.json`
      (it only works once the repo is public and `deploy/azure.json` is on
      `main`).
- [ ] Release workflow `.github/workflows/release.yml` is committed. It runs
      on a `v*` tag, refuses a tag that does not match the manifest version,
      runs `node --check` on `extension/*.js`, builds the zip and creates the
      GitHub Release. Before tagging, run the same syntax check locally with
      the Node version the runner will use: the extension files are ES
      modules (`import`, top-level `await` in `run.js`), and older Node
      versions reject them under `node --check` unless told they are modules.
      If in doubt, add `actions/setup-node` with Node 22 or later.
- [ ] The workflow uses the whole `CHANGELOG.md` as release notes. Either
      accept that or edit the Release afterwards to keep only the 0.6.0
      section.

## 2. Repository

- [ ] Docs in place: README, LICENSE, PRIVACY, SECURITY, CONTRIBUTING,
      CHANGELOG, TESTING, `docs/`.
- [ ] Screenshots in `docs/img/` (overview, by-date, setup, setup-aws; taken
      in demo mode) still match the final UI.
- [ ] History check before going public: no keys, SAS URLs, `.csv` key files,
      backup data or personal photos in any commit
      (`git log --all --name-only --format='' | sort -u`, and search for
      `AKIA`, `sig=`, `SecretAccessKey`). Check the commit author name and
      email are ones you are happy to publish.
- [ ] `.gitignore` still covers `backup/`, `dist/`, `poc-sample-files/`,
      `edge-profile/`.
- [ ] Push `main` to the `personal` remote
      (`github.com/ogamaniuk/google-photos-backup`).
- [ ] **Make the repo public:** Settings → General → Danger Zone → Change
      visibility → Public.
- [ ] **Enable private vulnerability reporting:** Settings → Code security →
      Private vulnerability reporting → Enable. Check that the link in
      [SECURITY.md](../SECURITY.md) opens the form.
- [ ] Repo description: "Back up your whole Google Photos library, as
      originals, to your own S3, Azure or Cloudflare R2 storage. Chrome/Edge
      extension." Topics: `google-photos`, `backup`, `chrome-extension`,
      `s3`, `azure-blob-storage`, `cloudflare-r2`, `byok`.
- [ ] Issues on. Add two issue templates if time allows: "Something broke"
      (browser, version, destination, Activity screenshot, keys removed) and
      "Feature request".
- [ ] Open the Deploy to Azure button from the README in a private window and
      check the portal loads the template.

## 3. Release

- [ ] `git tag v0.6.0 && git push personal v0.6.0`.
- [ ] The Actions run is green and the Release has
      `photos-backup-extension-0.6.0.zip`.
- [ ] If the run fails, fix it, then delete the tag (`git tag -d v0.6.0`,
      `git push personal :refs/tags/v0.6.0`) and any half-made Release, and
      tag again.
- [ ] Download the zip from the Release page (not from `dist/`) and use it
      for the tests below.

## 4. Fresh-profile tests

Do each with a **new browser profile**, the release zip, and a real Google
account. Follow [TESTING.md](../TESTING.md).

| | Chrome | Edge |
|---|---|---|
| Load unpacked, dashboard opens, account shown | [ ] | [ ] |
| AWS: manual fields + Test connection | [ ] | [ ] |
| AWS: drop the access-key `.csv` into the box | [ ] | [ ] |
| Azure: Deploy to Azure → paste `blobSasUrl` into the box | [ ] | [ ] |
| Azure: manual SAS URL | [ ] | [ ] |
| R2: paste the token page into the box, type the bucket name | [ ] | [ ] |
| An archive class (Deep Archive or Azure Archive) on a few files | [ ] | [ ] |
| Start, let it copy a few hundred items, including videos | [ ] | [ ] |
| Close the browser mid-run, reopen, Resume continues | [ ] | [ ] |
| Forget all progress, Start again: skips what is in the bucket | [ ] | [ ] |
| Switch destination: copies to the new place | [ ] | [ ] |
| Revoke the key mid-run: auto-pause with a clear reason | [ ] | [ ] |
| Sign out of Google mid-run: pauses and says to sign in | [ ] | [ ] |
| Sign in as another Google account: refuses to mix | [ ] | [ ] |
| By date tab matches the overview totals | [ ] | [ ] |
| Include videos off: totals drop, videos not copied | [ ] | [ ] |
| Gentle preset: stays at or under 1,500 items an hour | [ ] | [ ] |
| Spot-check 5 photos and 2 videos: sizes match Google Photos Info | [ ] | [ ] |
| Demo mode `run.html?demo=1` works | [ ] | [ ] |

Also: one run on a second machine or network if possible, and one tester who
has never used AWS, Azure or Cloudflare doing setup from the docs alone.

## 5. Store submissions

**Not planned (owner, 2026-12-01):** no Chrome Web Store submission; the
extension ships as the GitHub release zip. The items below stay for
reference only.

- [ ] **Chrome Web Store:** developer account registered (one-time
      registration fee), verified contact email set in the dashboard.
- [ ] **Edge Add-ons:** Partner Center account registered.
- [ ] Graphics ready: 128x128 icon, 440x280 small promo tile (Chrome),
      300x300 logo (Edge), screenshots at 1280x800 (list in
      [store-listing.md](store-listing.md)).
- [ ] Upload the same zip as the GitHub Release to both stores.
- [ ] Fill listing text, category, single purpose, permission
      justifications, data use answers and privacy policy URL from
      [store-listing.md](store-listing.md).
- [ ] Paste the reviewer notes (demo mode and how to test).
- [ ] Submit both. Review can take from a few days to a few weeks; extensions
      with broad host permissions often take longer.
- [ ] When approved: replace "coming soon" in the README with the store
      links, and add them to the Release notes.

## 6. Announce

- [ ] Final read of [launch-posts.md](launch-posts.md): numbers match the
      README, links work, nothing promised that is not shipped.
- [ ] Post Show HN on a weekday morning US time. Stay around for a few hours
      to answer questions.
- [ ] X thread, then the Reddit posts on separate days (check each
      subreddit's rules on self-promotion first).

## 7. After launch

- [ ] Watch issues daily for the first two weeks. Label breakages caused by
      Google changes so they are easy to find.
- [ ] Keep a short "Known issues" pinned issue if Google changes something.
- [ ] Patch releases: bump version, changelog line, tag, upload the new zip
      to both stores.

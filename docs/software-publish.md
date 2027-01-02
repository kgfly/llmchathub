# Publishing LLM Chat Hub to the Chrome Web Store

This document explains how LLM Chat Hub is published to the Chrome Web Store and how the
release is fully controlled by the GitHub `Release` workflow.

Every official release is driven by a `vX.Y.Z` Git tag. The tag is the single source of
truth for the version: the workflow writes it into `package.json` and `manifest.json`
before building, attaches the resulting zip to the GitHub Release, and uploads that same
zip to the Chrome Web Store. You do not manually bump the version or upload a file once
the one-time store setup below is done.

## Release flow at a glance

| Job in `.github/workflows/release.yml` | What it does |
| --- | --- |
| `meta` | Resolves the `vX.Y.Z` tag from a tag push or manual dispatch. Creates a missing tag only after the build passes. |
| `package` | Calls `package.yml`: writes the tag version into `package.json` and `manifest.json`, runs `npm run check`, and packs `release/llmchathub-<version>.zip`. |
| `publish` | Publishes the GitHub Release with `SHA256SUMS.txt` and build provenance attestations. |
| `store` | Downloads the already-built zip artifact, checks out the released tag, authenticates with the configured Chrome Web Store credentials, uploads and submits the zip to the Chrome Web Store, and writes the item status to the job summary. |

`nightly.yml` never uploads to the Chrome Web Store. Only `release.yml` publishes store
versions.

## 1. One-time manual store item creation

The Chrome Web Store API can upload and publish new versions to an existing item, but it
cannot create the item or fill in the store listing. Do this once in the
[Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole):

1. Register as a Chrome Web Store developer (Google charges a one-time registration fee).
2. Create a new item and upload an initial zip. You can build one locally:

   ```sh
   # Optional: set the initial version (must be X.Y.Z)
   node scripts/set-version.mjs 0.1.0
   npm run package
   ```

   Upload `release/llmchathub-0.1.0.zip` in the dashboard under **Upload new package**.
3. Fill in the store listing:
   - Name: **LLM Chat Hub**
   - Short description: open-source workspace that shows multiple AI chat websites side by
     side, grouped by country.
   - Detailed description: summarize the features from `README.md` (country-grouped
     sidebar, side-by-side panes and tabs, shared composer with multi-target send, saved
     spaces, custom platforms, local-only settings).
   - Category: productivity or developer tools, depending on the closest dashboard option.
   - Screenshots: use `assets/screenshot-1-640x400.png`, `screenshot-2-640x400.png`, and
     `screenshot-3-640x400.png` (640×400). The 128×128 icon is already in the package, and
     `assets/small-promo-tile-440x280.jpg` can be used as the small promo tile.
4. Privacy practices:
   - The developer does not collect, sell, or share user data. There is no backend,
     analytics, telemetry, or account system.
   - Prompts typed in the shared composer are processed locally and delivered directly to
     the selected AI website's page. They are not stored by the extension or sent to the
     developer.
   - Workspace settings (panes, tabs, spaces, custom platforms, theme) are stored locally
     in `chrome.storage.local`.
   - Explain every permission accurately. The common rejection reason is an unexplained
     permission or host access:
     - `storage` — saves local workspace settings.
     - `scripting` — registers the bundled local prompt bridge on the AI platform origins
       you open.
     - `declarativeNetRequest` — removes `X-Frame-Options` and Content-Security-Policy
       response headers for embedded AI `sub_frame` responses only, so those sites can be
       shown side by side. It does not redirect or inspect traffic.
     - Host permissions (`<all_urls>`) — needed to embed the built-in AI platforms and
       any custom AI chat URLs the user adds.
   - Host the privacy policy at a public URL and enter it in the dashboard. You can serve
     `docs/privacy-policy.md` through GitHub Pages, or use its public GitHub URL
     (`https://github.com/kgfly/llmchathub/blob/main/docs/privacy-policy.md`). Keep the
     policy in sync with the extension.
5. Choose visibility. **Unlisted** is useful while testing; **Public** requires Google's
   review. Save the listing and submit the first version for review if you want it live.
6. Find the two IDs you need for automation:
   - **Publisher ID**: Developer Dashboard → **Publisher → Settings** (or the account
     settings area). Copy the publisher ID.
   - **Item ID (extension ID)**: open the item in the dashboard and copy the long
     extension ID from its URL or item details.
7. Remember which version you uploaded manually. Chrome Web Store rejects re-uploading the
   same version. For example, if you uploaded `0.1.0` manually, the first automated
   release tag should be `v0.2.0` (or any higher version).

## 2. Configure Chrome Web Store API credentials

Programmatic publishing uses the Chrome Web Store API v2 with a Google **service account**,
the same solution used by `markdown-marp-reader`. You need a Google Cloud project with the
**Chrome Web Store API** enabled. The API itself is free; no billing account is required.

Credentials live only in GitHub Actions secrets; once configured, releases work from any
box and from the GitHub web UI.

1. In the [Google Cloud Console](https://console.cloud.google.com/), create or select a
   project.
2. Go to **APIs & Services → Library**, search for **Chrome Web Store API**, and enable it.
3. Go to **IAM & Admin → Service Accounts → Create service account**. Give it a name such
   as `llmchathub-cws`; no IAM roles are needed.
4. Open the service account → **Keys → Add key → Create new key → JSON** and download the
   key file. Treat it as a password.
5. In the Chrome Web Store Developer Dashboard, open the publisher account settings
   (**Account**) and add the service account's e-mail address (`client_email` in the JSON)
   as an authorized account. Only one service account can be attached to a publisher.
6. Store the key JSON as a GitHub secret, plus the publisher ID and item ID. Use either
   the GitHub web UI (**Settings → Secrets and variables → Actions → New repository
   secret**) or the commands below:

   ```sh
   gh secret set CWS_SERVICE_ACCOUNT_JSON < service-account.json
   gh secret set CWS_PUBLISHER_ID --body "<publisher-id>"
   gh variable set CWS_ITEM_ID --body "<extension-id>"
   ```

   `CWS_ITEM_ID` is the extension ID from the Dashboard item; unlike `markdown-marp-reader`
   (which hardcodes its store ID), `llmchathub` reads it from this variable.
7. Delete the local JSON file after uploading it to GitHub. If it leaks, delete the key in
   Google Cloud and create a new one.

No OAuth consent screen is involved, and the service-account key does not expire on a
timer. The `store` job passes `CWS_SERVICE_ACCOUNT_JSON` to `scripts/publish-store.mjs`,
which signs a JWT and exchanges it for a short-lived access token inside the GitHub runner.

### Verify the configuration

```sh
gh secret list
gh variable list
```

You should see `CWS_SERVICE_ACCOUNT_JSON` and `CWS_PUBLISHER_ID` as secrets, and
`CWS_ITEM_ID` as a variable. Never commit credentials or key files to the repository.

## 3. Cut a release

The version, manifest, zip filename, GitHub Release, and Chrome Web Store upload all come
from one tag. After the one-time setup above, release with either method.

### Option A — Push a tag

```sh
git tag -a v0.2.0 -m "v0.2.0"
git push origin v0.2.0
```

### Option B — Run the workflow manually

In GitHub: **Actions → Release → Run workflow**.

- `tag`: leave empty to use `v<package.json version>`, or enter an explicit `vX.Y.Z`.
  If the tag does not exist yet, the workflow creates it at the selected default-branch
  commit only after the build gate passes. Existing tags are never moved.
- `store`: keep `true` to submit the release to the Chrome Web Store, or uncheck it to
  create only the GitHub Release.

The workflow then:

1. Validates the tag is exactly `vX.Y.Z`.
2. Runs `scripts/set-version.mjs <version>`, so the built `manifest.json` and
   `package.json` carry the tag version even if the checked-in files were not bumped.
3. Runs `npm run check` and packs `release/llmchathub-<version>.zip` as the
   `extension-zip` artifact.
4. Creates the GitHub Release, checksums, and provenance attestations.
5. In the `store` job, downloads that exact artifact (no rebuild), checks out the released
   tag, takes the latest `scripts/publish-store.mjs` and `scripts/set-version.mjs` from the
   default branch, writes the tag version into `package.json`/`manifest.json`, and runs:

   ```sh
   node scripts/publish-store.mjs --zip "release/llmchathub-${VERSION}.zip"
   ```

   The script calls the Chrome Web Store API v2 to upload the zip and submit it for
   review. It also writes the item's current status to the workflow job summary.

### What happens when secrets are missing

If `CWS_SERVICE_ACCOUNT_JSON` is not configured, the `store` job prints a notice and adds
a manual-upload checklist to the job summary. The release itself still succeeds. If the
service-account secret is present but `CWS_PUBLISHER_ID` or `CWS_ITEM_ID` is missing, the
job fails loudly so the misconfiguration is fixed.

## 4. Version rules

- **The tag controls the version.** For an official release, create `vX.Y.Z`; the
  workflow derives `X.Y.Z`, writes it into `manifest.json` and `package.json`, builds, and
  uploads that version. Do not rely on manually edited versions in the repository.
- **Store versions must increase.** Chrome Web Store rejects an upload whose manifest
  version already exists. Use a new tag (for example `v0.2.1`) for the next store update.
- **Re-running is safe.** Before uploading, `publish-store.mjs` checks the item status. If
  the version is already published or already submitted for review, it exits successfully
  without touching the store. A publish rejected because a review is already pending is
  downgraded to a warning.
- **Review is asynchronous.** The API returns a submitted/pending state; Google reviews
  the update for hours or days. The GitHub Release can exist before the store listing
  shows the new version.
- **Visibility changes are manual.** Changing Unlisted ↔ Public in the dashboard may
  require publishing manually once before automated publishes are accepted again.

## 5. Manual fallback and local checks

No local machine is required for releases: the **Release** workflow can be started from
the GitHub web UI, and the `store` job runs on a GitHub-hosted runner with its own
ephemeral credentials.

For an optional manual dashboard upload without any API setup, download
`llmchathub-<version>.zip` from the GitHub Release and use **Upload new package → Submit
for review** in the Developer Dashboard.

Local checks are optional; the workflow and all credentials live in GitHub, so no local
setup is required to release. If you run the publisher locally for debugging, export the
same service-account credential the workflow uses:

```sh
export CWS_SERVICE_ACCOUNT_JSON="<path-or-json>"
export CWS_PUBLISHER_ID="<publisher-id>"
export CWS_ITEM_ID="<extension-id>"
npm run store:status
npm run store:publish -- --dry-run
npm run store:publish -- --zip release/llmchathub-0.2.0.zip
```

Useful options for `scripts/publish-store.mjs`:

| Option | Meaning |
| --- | --- |
| `--status` | Print the item's published/submitted revision state as JSON. |
| `--dry-run` | Validate credentials, status, and zip path, then stop before uploading. |
| `--zip <file>` | Upload a specific zip instead of `release/llmchathub-<version>.zip`. |
| `--skip-review` | Upload without submitting for review (dashboard draft). |
| `--force` | Upload even if the checked version is already published/submitted. |

## 6. Store listing and policy checklist

Before the first public release, verify:

- [ ] Name, short description, detailed description, category, and language are complete.
- [ ] At least one 640×400 or 1280×800 screenshot is uploaded (`assets/screenshot-*.png`).
- [ ] The privacy policy URL is public and matches `docs/privacy-policy.md`.
- [ ] Single purpose is clear: open multiple AI chat sites side by side and send prompts
      to the selected ones.
- [ ] Every permission has a justification in the privacy practices form, especially
      `host_permissions` (`<all_urls>`) and `declarativeNetRequest` header removal for
      embedded AI subframes.
- [ ] Data usage declarations accurately state that the developer does not collect or
      sell user data, while noting that embedded third-party AI sites operate under their
      own policies.
- [ ] The item uses no remote code; `npm run validate` confirms the zip references only
      bundled local files.
- [ ] The version uploaded matches the release tag and is higher than the previous store
      version.

## 7. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `store` job notices it is skipping | `CWS_SERVICE_ACCOUNT_JSON` is missing from the repository secrets. Add it and rerun the release workflow for the same tag. |
| `401` / `403` from the Web Store API | Enable the Chrome Web Store API in the right Google Cloud project; add the service account e-mail to the Developer Dashboard; check `CWS_PUBLISHER_ID` and `CWS_ITEM_ID`. |
| Service account token fails | Recreate the JSON key and re-upload `CWS_SERVICE_ACCOUNT_JSON`; make sure the key is for the service account attached to the publisher. |
| `the uploaded package is X but package.json says Y` | The tag version and built zip version disagree. Check that `package.yml` received the tag version and the artifact was not replaced. |
| Upload rejected because version already exists | Create a new higher tag (for example `v0.2.1`); the store does not accept duplicate versions. |
| Publish rejected while a review is pending | Wait for the pending review or check the dashboard; the script downgrades this to a warning and leaves the run green. |
| Item is taken down | Resolve the policy issue in the Developer Dashboard before publishing again; the script refuses to upload to a taken-down item. |
| Store status shows a warning | The API's `warningInfo` is mirrored into `::warning::` annotations and the job summary; review the item in the dashboard. |
| Manual dashboard upload required | The release's `extension-zip` artifact (`llmchathub-<version>.zip`) is attached to the GitHub Release and to the workflow run. |

## 8. Security notes

- Chrome Web Store credentials live only in GitHub Actions secrets; releases need no local
  key file or environment file on any machine.
- The workflow uses `permissions: contents: read` for the `store` job, checks out the
  released tag, and does not push to the repository.
- The service-account JSON is never written to logs. Delete local key files after uploading
  them to GitHub Secrets and rotate them if exposed.
- The zip sent to the store is the same artifact attached to the GitHub Release and
  covered by `SHA256SUMS.txt` and provenance attestations, so users can verify exactly
  what was published.
- To require human approval before the store upload, attach a `chrome-web-store`
  [GitHub Environment](https://docs.github.com/actions/deployment/environments) with
  required reviewers to the `store` job.

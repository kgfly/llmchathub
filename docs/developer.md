# Developer guide

This document explains how LLM Chat Hub is put together, how to run it from source, how
to package it, and how to add platforms or countries.

## Requirements

- **Chrome or Edge 111+** (Manifest V3, `declarativeNetRequest`, `scripting`).
- **Node.js 18+** only for packaging. The extension itself has no runtime dependencies and
  no bundler.
- A POSIX shell or PowerShell for the optional commands below. The build script is plain
  Node and works on Windows, macOS and Linux.

## Quick start

```bash
git clone https://github.com/kgfly/llmchathub.git
cd llmchathub
```

1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the repository root — the directory that contains
   `manifest.json`, `src/` and `assets/`.
4. Pin the extension and click the toolbar icon to open `src/hub.html`.
5. After editing code, click the reload button on the extension card. Reload the hub tab.

The unpacked extension does not need `npm install`: there are no dependencies.

## Build and package

```bash
npm run build
```

This runs [`scripts/build.mjs`](../scripts/build.mjs) and writes the clean runtime tree to
`dist/`:

```
manifest.json
assets/icon16.png assets/icon32.png assets/icon48.png assets/icon128.png assets/logo.svg
src/background.js src/content.js src/hub.html src/hub.css src/hub.js src/platforms.js
```

The repository root stays loadable directly for development; `dist/` is what gets
validated and packaged.

```bash
npm run validate                # check dist/: MV3 manifest, version match, files, icons
npm run package                 # build dist/ and create release/llmchathub-<version>.zip
npm run check                   # build + validate, the same gate CI runs
```

The packaging script uses Node's built-in `zlib` and a tiny deterministic ZIP writer, so
no archive tool or runtime dependency is required.

To install the packaged archive:

1. Extract `release/llmchathub-<version>.zip` to a folder.
2. Load that folder with **Load unpacked** as above.

### Firefox

The current manifest targets Chromium browsers. A Firefox port needs:

- a `browser_specific_settings.gecko.id`, and
- `background.scripts` instead of (or in addition to) `background.service_worker` for
  older Firefox versions,

and `declarativeNetRequestWithHostAccess` may be required for header modification. Keep
these changes in a separate manifest variant so the Chrome package stays untouched.

### Versioning

`manifest.json` and `package.json` must carry the same version; `npm run validate`
enforces this. Release automation derives the version from the release tag and writes it
into both files during the build (`scripts/set-version.mjs`), so a manual **Release**
dispatch does not require a matching checked-in version. To keep local builds and
nightlies aligned with the next release, update both files anyway. The build script names
the archive from `package.json`. Bump `minimum_chrome_version` if you start using newer
web-platform features.

## Project layout

| Path | Purpose |
| --- | --- |
| `manifest.json` | MV3 entry point: permissions, action, service worker, icons. |
| `src/platforms.js` | `COUNTRIES` and `PLATFORMS` catalogs shared by the UI and worker. |
| `src/hub.html` | Workspace document: sidebar, toolbars, columns, composer, dialogs. |
| `src/hub.css` | Theme variables (light/dark/auto), layout, components. |
| `src/hub.js` | Application logic: catalog rendering, spaces, columns, composer. |
| `src/content.js` | Frame bridge injected into platform pages; fills and submits prompts. |
| `src/background.js` | Registers the bridge on platform origins and deletes framing headers. |
| `scripts/build.mjs` | Copies the runtime files into `dist/` and writes `dist/llmchathub-<version>.zip`. |
| `scripts/validate.mjs` | Validates the built MV3 extension in `dist/`. |
| `scripts/package.mjs` | Packs `dist/` into `release/llmchathub-<version>.zip`. |
| `scripts/set-version.mjs` | Writes a release version into `package.json` and `manifest.json`. |
| `scripts/publish-store.mjs` | Uploads the release zip to the Chrome Web Store API v2 and submits it for review. |
| `scripts/lib/` | Dependency-free ZIP writer and file helpers. |
| `assets/` | Logo (SVG), extension icons (PNG), store screenshots and promo tile. |
| `docs/software-publish.md` | Chrome Web Store item setup, API credentials, and automated release publishing. |
| `dist/` | Generated loadable extension tree and local zip (git-ignored). |
| `release/` | Generated release zips (git-ignored). |
| `.github/workflows/` | PR, shared package, nightly and release workflows. |

## How it works

### 1. Country-grouped catalog

[`src/platforms.js`](../src/platforms.js) exports:

```js
export const COUNTRIES = [
  { code: 'CN', name: 'China', flag: '🇨🇳' },
  // …
];

export const PLATFORMS = [
  { id, name, vendor, country, url, color },
  // …
];
```

`country` is a country code from `COUNTRIES`. The sidebar groups platforms by country,
sorts groups in `COUNTRIES` order, and lets the user filter by platform, company or
country. Custom platforms can use a code, a country name, or a free-form country label;
common aliases (`usa`, `french`, `china`, `korea`, …) are normalised in `hub.js`.

### 2. Embedding blocked sites

Many AI sites send `X-Frame-Options: DENY` or `Content-Security-Policy: frame-ancestors …`.
On install, startup and whenever the catalog changes, `src/background.js`:

1. Reads the built-in catalog plus `customPlatforms` from `chrome.storage.local`.
2. Registers a dynamic content script for the platform origins with
   `allFrames: true`, so the bridge exists inside each embedded frame.
3. Rebuilds dynamic `declarativeNetRequest` rules that **remove**
   `x-frame-options`, `content-security-policy` and
   `content-security-policy-report-only` from **`sub_frame` responses only**.

Nothing is proxied. The rules are scoped to the hostnames in the catalog and apply only
when a document is loaded as a sub-frame. This is why the extension requests
`host_permissions: ["<all_urls>"]`: custom platforms are user-defined, so host access
cannot be enumerated up front. The content-script bridge is still registered only on
catalog domains.

If a platform redirects to another hostname that also blocks framing, add that hostname as
a custom platform (even a placeholder entry) or extend the catalog.

Two ordering details keep the bridge reliable:

- `hub.js` flushes pending state to `chrome.storage.local` **before** asking the worker to
  sync, so a platform added a moment ago is already registered when its column opens.
- Each column pings its frame and retries the ping once. If the bridge never answers,
  the hub reloads that frame once (a document that missed the dynamic registration will
  pick it up on the next load) and then reports an error status instead of silently
  accepting prompts.

### 3. Shared composer protocol

The hub page talks to each frame with `window.postMessage`. No background round-trip is
needed, which keeps the code simple and works after frame navigation.

Hub → frame:

```js
iframe.contentWindow.postMessage(
  { source: 'llmchathub', type: 'LLMHUB_FILL' | 'LLMHUB_SEND' | 'LLMHUB_PING', text },
  '*',
);
```

Frame → hub (`src/content.js`):

```js
window.parent.postMessage(
  { source: 'llmchathub-frame', type: 'LLMHUB_RESULT', action, ok, detail, url },
  '*',
);
```

Safety rules in the content script:

- Only messages whose `event.source === window.parent` are accepted.
- Only messages whose `event.origin` equals `chrome-extension://<this-extension-id>` are
  accepted, so a random website cannot drive the bridge.
- The hub correlates replies by comparing `event.source` with each iframe's
  `contentWindow`, not by trusting the payload's URL.

Prompt filling is best effort:

1. `COMPOSER_SELECTORS` maps a hostname suffix to likely composer selectors.
2. A generic fallback picks the largest visible `textarea`, text input,
   `[contenteditable="true"]` or `[role="textbox"]`.
3. Text is inserted through the native value setter (for inputs) or
   `document.execCommand('insertText')` (for rich editors), followed by `input`/`change`
   events.
4. Sending clicks a visible button labelled send/submit/发送/提交 when possible, otherwise
   dispatches an `Enter` key sequence.

When a platform redesigns its composer, update `COMPOSER_SELECTORS` for that hostname.
Keep the generic fallback permissive; it covers most unreleased selectors.

### 4. State

Everything is stored under one `chrome.storage.local` key, `hubState`:

```js
{
  theme: 'auto' | 'light' | 'dark',
  sidebarCollapsed: boolean,
  selected: ['chatgpt', 'deepseek', …], // open columns, in order
  customPlatforms: [{ id, name, vendor, country, url, color, custom: true }],
  spaces: [{ id, name, platformIds: ['chatgpt', …] }],
  widths: { chatgpt: 420, … },
}
```

The background worker reads the same key to discover custom platform origins. There is no
sync across devices.

## Adding a platform

1. Open `src/platforms.js`.
2. Add an object to `PLATFORMS` under the matching country section:

```js
{
  id: 'my-ai',              // unique, URL-safe, stable
  name: 'My AI',
  vendor: 'My Company',
  country: 'US',            // code from COUNTRIES
  url: 'https://chat.example.com/',
  color: '#2563eb',         // avatar/header colour
}
```

3. Reload the extension (the catalog is bundled, not fetched).
4. Verify that the site loads in a column and that its composer is found. Add a
   `COMPOSER_SELECTORS` entry in `src/content.js` if the generic fallback is not enough.
5. Update the catalog table in `README.md` and the platform count if it changed.

Use a URL that lands directly on the chat interface, not a marketing page. Prefer
`https://` and avoid login/redirect URLs.

## Adding a country

1. Add an entry to `COUNTRIES` in `src/platforms.js`:

```js
{ code: 'DE', name: 'Germany', flag: '🇩🇪' },
```

2. Point one or more platforms at `country: 'DE'`.
3. If custom platforms are expected to use an alias (for example `germany`), add it to
   `COUNTRY_ALIASES` in `src/hub.js`.
4. Reload the extension. Groups are ordered as they appear in `COUNTRIES`.

## Permissions and security

| Permission | Why it is needed |
| --- | --- |
| `storage` | Save settings, spaces, custom platforms and widths; remember the hub tab. |
| `scripting` | Register the frame bridge dynamically on catalog domains. |
| `declarativeNetRequest` | Remove framing headers from sub-frame responses. |
| `host_permissions: <all_urls>` | Support user-defined custom platforms and modify their headers. |

Security notes:

- The bridge is injected on catalog domains only, not on every page.
- Messages are accepted only from this extension's own origin and only from the direct
  parent frame.
- Custom platform URLs are restricted to `http:` and `https:`; `javascript:` and other
  schemes are rejected.
- Removing CSP is powerful. Keep the rules restricted to `sub_frame` and to catalog
  hostnames; do not broaden them to `main_frame`.

## Debugging

- **Service worker:** `chrome://extensions` → LLM Chat Hub → **service worker**. Check for
  `declarativeNetRequest` registration errors and `scripting` failures.
- **Registered content scripts:** in the service-worker console, run
  `chrome.scripting.getRegisteredContentScripts()`.
- **Dynamic rules:** run `chrome.declarativeNetRequest.getDynamicRules()`.
- **Hub page:** right-click inside the hub → **Inspect**. State is visible with
  `chrome.storage.local.get('hubState')`.
- **Inside a platform frame:** use the DevTools frame selector (top-left dropdown in the
  console) to inspect console logs from `content.js`. Logs are intentionally quiet.
- **Site refuses to load:** confirm the rule exists for its hostname. Some sites require a
  top-level sign-in or block third-party cookies; sign in in a tab and reload the column.
- **Send does nothing:** inspect the frame and check whether the bridge replied. The helper
  functions are private to `content.js`; add temporary `console.log` calls there and update
  `COMPOSER_SELECTORS`.

After changing `manifest.json`, `src/background.js` or `src/platforms.js`, press the
extension reload button and then reload the hub tab. Dynamic registrations survive worker
restarts but not extension reloads until the background runs again.

## Manual smoke checklist

There is no automated test suite yet (by design — the UI and third-party sites are highly
environment-dependent). Before a release, check:

1. Load unpacked and open the hub: country groups render with correct counts.
2. Open one platform per country; each column loads or shows the site's own error inside
   the frame.
3. Sign in to at least one platform, use **Fill**, then **Send**, and confirm the message
   appears.
4. Resize a column, close it, reopen it; width persists.
5. Save a space, close all, load the space; the same columns return.
6. Add a custom platform with a new country; it appears in the correct group and its URL
   loads. Remove it again.
7. Toggle theme and collapse/expand the sidebar; reload the hub and confirm persistence.
8. Run `npm run package`, extract `release/llmchathub-<version>.zip`, load it, and repeat
   steps 1–3.

## CI and releases

- **PR** (`.github/workflows/pr.yml`) runs on pull requests and pushes to `main`:
  builds and validates the extension on Linux, macOS and Windows, then packages the zip.
- **Package** (`.github/workflows/package.yml`) is the reusable workflow shared by
  nightly and release builds.
- **Nightly** (`.github/workflows/nightly.yml`) runs daily at 09:00 UTC (and manually).
  It builds only if `main` moved since the last nightly, publishes
  `nightly-YYYYMMDD` as a pre-release with `llmchathub-nightly-YYYYMMDD.zip` and
  `SHA256SUMS.txt`, and keeps the 3 most recent nightlies.
- **Release** (`.github/workflows/release.yml`) runs when a `vX.Y.Z` tag is pushed or
  dispatched manually. It takes the version from the tag, writes it into `package.json`
  and `manifest.json` for the build, publishes `llmchathub-<version>.zip` plus
  `SHA256SUMS.txt`, and records GitHub build provenance. A manual run can create the tag
  when it does not exist yet; the tag is created only after the build passes. After the
  GitHub Release is created, the `store` job uploads that same zip to the Chrome Web Store
  and submits it for review when the `CWS_*` credentials are configured; without them it
  skips with a notice.

## Publishing to the Chrome Web Store

The full walkthrough — one-time store item creation, store listing and permission
justifications, Chrome Web Store API credentials, release tagging, version rules, manual
fallback, and troubleshooting — is in [docs/software-publish.md](software-publish.md).

The credential setup follows `markdown-marp-reader`'s service-account solution: store
credentials live only in GitHub Actions secrets, so releasing needs no local key file or
environment file on any machine. Set `CWS_SERVICE_ACCOUNT_JSON` and `CWS_PUBLISHER_ID` as
secrets; the extension ID is hardcoded in `scripts/publish-store.mjs`.

The short version after the one-time setup:

```sh
git tag -a v0.2.0 -m "v0.2.0"
git push origin v0.2.0
```

The `Release` workflow uses `v0.2.0` as the manifest version, builds and validates the
extension, creates the GitHub Release, and submits the same zip to the Chrome Web Store.

No local tools are needed to release: trigger **Actions → Release → Run workflow** from
any browser, or push a tag from any clone. Optional local helpers:

```sh
npm run store:status
npm run store:publish -- --dry-run
```

## Release checklist

1. Update the README if the catalog or user-facing behavior changed.
2. Run `npm run check`.
3. Load the extracted archive as an unpacked extension and run the smoke checklist when
   the change affects the UI.
4. Push a `vX.Y.Z` tag or run the **Release** workflow manually. The tag version is
   authoritative; `package.json` and `manifest.json` are rewritten during the build.
5. Verify the published asset with
   `gh attestation verify llmchathub-<version>.zip -R kgfly/llmchathub`.
6. Check the `store` job summary for the Chrome Web Store submission state (or the manual
   upload checklist when credentials are not configured).

## License

MIT. See [LICENSE](../LICENSE).

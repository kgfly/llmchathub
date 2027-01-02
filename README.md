<p align="center">
  <img src="assets/logo.svg" width="88" height="88" alt="LLM Chat Hub logo">
</p>

# LLM Chat Hub

**Your favorite AIs. One simple place — grouped by country.**

LLM Chat Hub is a free, open-source (MIT) browser extension that puts multiple AI chat
platforms side by side in a single workspace. Instead of mixing every product into one
alphabetical list, the sidebar is organised by the country where each company is based:
**China 🇨🇳, France 🇫🇷, Japan 🇯🇵, South Korea 🇰🇷 and the United States 🇺🇸**.

Open ChatGPT next to DeepSeek, Claude next to Mistral, or Gemini next to Qwen. Ask each
one independently, or type once and send the same prompt to several platforms at the same
time. No API keys, no hub account, and no telemetry.

## Features

- **Listed by country.** Every platform carries its company and country, so the sidebar
  answers “which AIs come from where?” at a glance. Custom platforms join the country
  group you choose.
- **Side by side.** Open as many platforms as you like as resizable columns. Reorder your
  attention, not your tabs.
- **Ask together.** Use the shared composer to fill or send one prompt to every open
  platform, or pick any combination of open tabs in the **Send to** menu.
- **Spaces.** Save the current set of platforms as a named space for writing, research or
  everyday use, and reopen it later.
- **Bring your own sites.** Add any AI chat website as a custom platform with a name,
  company, country and URL.
- **Your accounts stay yours.** Sign in on each platform's original website inside the
  hub. The extension does not proxy, store or inspect conversations.
- **Light, dark or auto** theme, with a collapsible sidebar and keyboard-friendly controls.

## Platform catalog

37 platforms are built in. The same list is available in
[`src/platforms.js`](src/platforms.js); adding another one takes a single object.

### 🇨🇳 China

| Platform | Company | Website |
| --- | --- | --- |
| ChatGLM | Zhipu AI | <https://chatglm.cn/> |
| DeepSeek | DeepSeek | <https://chat.deepseek.com/> |
| DianDian | Xiaohongshu | <https://dots.ai/> |
| Dola | ByteDance | <https://www.dola.ai/> |
| DouBao | ByteDance | <https://www.doubao.com/chat/> |
| Ernie | Baidu | <https://wenxin.baidu.com/> |
| Kimi | Moonshot AI | <https://www.kimi.com/> |
| Kimi.ai | Moonshot AI | <https://www.kimi.ai/> |
| LingGuang | Ant Group | <https://www.lingguang.com/> |
| LongCat | Meituan | <https://longcat.ai/> |
| Metaso | MetaSota | <https://metaso.cn/> |
| MiMo | Xiaomi | <https://mimo.xiaomi.com/> |
| MiniMax AI | MiniMax | <https://hailuoai.com/> |
| MiniMax Agent | MiniMax | <https://agent.minimax.io/> |
| NaMi AI Search | 360 | <https://www.n.cn/> |
| Qwen | Alibaba | <https://www.qianwen.com/> |
| Qwen.ai | Alibaba | <https://qwen.ai/> |
| SenseChat | SenseTime | <https://chat.sensetime.com/> |
| StepFun AI | StepFun | <https://yuewen.cn/> |
| YuanBao | Tencent | <https://yuanbao.tencent.com/> |
| Z.ai | Zhipu AI | <https://chat.z.ai/> |
| Z.ai (CN) | Zhipu AI | <https://chatglm.cn/> |
| Zhihu Zhida | Zhihu | <https://zhida.zhihu.com/> |

### 🇫🇷 France

| Platform | Company | Website |
| --- | --- | --- |
| Mistral (Le Chat) | Mistral AI | <https://chat.mistral.ai/> |

### 🇯🇵 Japan

| Platform | Company | Website |
| --- | --- | --- |
| Felo | Sparticle | <https://felo.ai/> |

### 🇰🇷 South Korea

| Platform | Company | Website |
| --- | --- | --- |
| Liner | Liner | <https://liner.com/> |

### 🇺🇸 United States

| Platform | Company | Website |
| --- | --- | --- |
| ChatGPT | OpenAI | <https://chatgpt.com/> |
| Claude | Anthropic | <https://claude.ai/new> |
| Copilot | Microsoft | <https://copilot.microsoft.com/> |
| Copilot (GitHub) | GitHub | <https://github.com/copilot> |
| Copilot (Legacy) | Microsoft | <https://www.bing.com/chat> |
| Gemini | Google | <https://gemini.google.com/app> |
| Genspark | Genspark | <https://www.genspark.ai/> |
| Grok | xAI | <https://grok.com/> |
| Meta AI | Meta | <https://www.meta.ai/> |
| Perplexity | Perplexity AI | <https://www.perplexity.ai/> |
| Poe | Quora | <https://poe.com/> |

## Install

**Chrome Web Store (recommended, installs updates automatically):**
<https://chromewebstore.google.com/detail/llm-chat-hub/bgojgmagakclkmamkgkbcpihfnfjlakp>

Or load it as an unpacked Chrome/Edge extension:

1. Download or clone this repository.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the repository root (the folder containing
   `manifest.json`).
5. Pin **LLM Chat Hub** and click its toolbar icon. The hub opens in a new tab.

To build a distributable archive, run `npm run package` and extract
`release/llmchathub-<version>.zip`, then load the extracted folder. `npm run build` writes
a fresh loadable extension tree to `dist/`, and `npm run check` runs the build and
validation gate locally. Official releases and nightly builds are published by GitHub
Actions; full build, packaging and release instructions live in
[docs/developer.md](docs/developer.md).

Requires Chrome or Edge 111+ (Manifest V3). Firefox needs a small manifest port; see the
developer guide.

## Get started

1. Open the hub and pick platforms from the country-grouped sidebar. Three platforms are
   open on first run to show the idea.
2. Sign in on each platform the first time. Sessions stay inside their own frames.
3. Type a question in the composer and press **Send** to deliver it to all open platforms,
   or select one or more targets in the **Send to** menu. **Fill** inserts the text without
   sending.
4. Save the current arrangement as a **space** so you can return to it later.
5. Use **Add custom platform** for anything missing, and set the country so it lands in the
   right group.

## Privacy

- The hub runs locally. It has no backend, no analytics and no account system.
- Platform credentials and conversations stay between the browser and the AI website.
- Settings, custom platforms, spaces and column widths are stored in
  `chrome.storage.local` on your machine.
- To embed sites that send `X-Frame-Options` or a restrictive
  `Content-Security-Policy`, the extension removes those response headers **for
  sub-frames only**, using a local `declarativeNetRequest` rule. No traffic is redirected
  or inspected.
- The extension requests access to all sites so that custom platforms work. The bridge
  script is only registered on the domains in the platform catalog.

## Notes and limitations

- Embedding is best effort. Platforms change headers, bot protection, sign-in flows and
  third-party cookie rules regularly. If a site refuses to load, open it in a tab, sign
  in, then reload the column.
- Shared-composer delivery uses DOM automation. Most major platforms are covered by
  selector hints plus a generic fallback, but a redesign can temporarily break sending.
- Some sites still cannot be embedded even without `X-Frame-Options` (for example because
  of `frame-ancestors` enforced elsewhere, WebAuthn/SSO restrictions or browser policies).
- The extension does not bypass paywalls, rate limits or regional restrictions. Platform
  accounts, subscriptions and network access are your responsibility.

## Development

```
src/platforms.js   platform catalog (single source of truth)
src/hub.html/css   workspace UI
src/hub.js         sidebar, columns, spaces, shared composer
src/content.js     frame bridge that fills prompts
src/background.js  dynamic content-script + header-rule registration
scripts/build.mjs  dependency-free packager
```

See [docs/developer.md](docs/developer.md) for architecture, build/install steps, how to
add a platform or country, and debugging tips. There is no automated test suite yet.

Releases are driven by `vX.Y.Z` tags: the GitHub `Release` action writes the tag version
into the manifest, builds and validates the zip, publishes the GitHub Release, and submits
the same zip to the Chrome Web Store when the store credentials are configured. See
[docs/software-publish.md](docs/software-publish.md) for the detailed setup steps.

## License

MIT © 2026 kgfly. See [LICENSE](LICENSE).

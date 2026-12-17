# LLM Chat Hub — Privacy Policy

_Last updated: December 16, 2026_

LLM Chat Hub is an open-source Chrome extension that lets you open multiple AI chat websites side by side in one browser workspace, organized by the country of each provider. This policy explains what data the extension handles, how it is used, and how it is protected.

## Summary

- LLM Chat Hub has one purpose: embedding AI chat websites side by side and helping you fill or send prompts to the AI chats you choose.
- The extension does not collect, transmit, sell, or share your personal data with the developer or any third party.
- The extension does not use analytics, telemetry, advertising, or tracking.
- Prompts and chat content are not stored by the extension.
- Your workspace settings are stored locally in your browser.

## User data the extension handles

The extension handles the following limited categories of user data solely to provide its single purpose:

### Personal communications

When you type a prompt in the shared composer and click **Fill** or **Send**, the extension temporarily processes that prompt text and passes it to the AI chat website you selected. The prompt is not stored by the extension and is not sent to the developer. The receiving AI provider handles that message under its own privacy policy.

The extension does not read, store, or transmit your AI conversation history or chat messages already on those websites.

### Website content

To deliver prompts and display AI chats inside the hub, the extension accesses the AI web pages you open:

- It locates the page's chat input and send button so it can fill or send a prompt you entered.
- It displays the AI chat websites inside embedded frames within the workspace.
- It removes frame-blocking response headers for those embedded AI pages so they can be shown side by side.

This processing happens locally in your browser. It is not used for advertising, profiling, or any purpose unrelated to operating the hub.

### Local workspace settings

The extension stores configuration in `chrome.storage.local` on your device, including:

- Open panes, tabs, and the active tab in each pane
- Saved spaces and their platform selections
- Custom platforms you add (name, company, country, and URL)
- Theme and sidebar preferences

These settings remain on your device and are used only to restore your workspace. Removing the extension or clearing its extension data deletes them.

## How the extension uses permissions

- **storage** — saves the local workspace settings described above.
- **scripting** — registers the extension's bundled local content script on the AI chat origins you open so it can fill and send prompts you enter.
- **declarativeNetRequest** — removes `X-Frame-Options` and Content-Security-Policy response headers only for embedded AI subframes so those pages can be shown inside the hub. It does not block, redirect, or modify requests.
- **Host permissions** — allow the extension to embed the built-in AI platforms and any custom AI chat URLs you add, and to run the local prompt bridge on those origins.

The extension does not load or execute remote code.

## What the extension does not do

- It does not create an account or require API keys.
- It does not proxy your traffic through a developer-controlled server.
- It does not read your passwords, cookies, or authentication credentials.
- It does not collect your browsing history.
- It does not monitor clicks, mouse movement, scrolling, or keystrokes for analytics.
- It does not store your prompts, conversations, or chat history.
- It does not sell, rent, or transfer user data to third parties.
- It does not use user data to determine creditworthiness or for lending purposes.
- It does not use user data for personalized advertising or any purpose unrelated to its single purpose.

## Third-party AI websites

AI chat websites embedded in the hub are operated by their respective providers, not by LLM Chat Hub. When you use those websites, you interact directly with them and their own terms and privacy policies apply. The extension does not control how those providers process your messages.

## Data retention and deletion

The extension retains only your local workspace settings until you delete them. You can remove saved spaces, custom platforms, or panes in the extension, or uninstall the extension to remove its local storage. The developer does not hold a copy of this data.

## Data security

Because the extension does not transmit user data to the developer, there is no developer server or database storing your information. AI websites loaded in the hub are expected to use HTTPS. You should only add custom platforms you trust.

## Limited Use disclosure

The use of information received from Google APIs will adhere to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), including the [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use/).

## Children's privacy

LLM Chat Hub is not directed to children under 13 and does not knowingly collect personal information from children.

## Changes to this policy

If this policy changes, the updated version will be published in this repository with a new "Last updated" date.

## Contact

Questions about this policy can be opened as an issue at [github.com/kgfly/llmchathub/issues](https://github.com/kgfly/llmchathub/issues).

Source code: [github.com/kgfly/llmchathub](https://github.com/kgfly/llmchathub)

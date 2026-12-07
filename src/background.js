// Service worker: registers the frame bridge on AI domains and removes the
// headers that would otherwise stop those sites from being embedded.

import { PLATFORMS } from './platforms.js';

const STORAGE_KEY = 'hubState';
const CONTENT_SCRIPT_ID = 'llmchathub-bridge';
const RULE_ID_BASE = 1000;

chrome.runtime.onInstalled.addListener(() => {
  void syncPlatformIntegrations();
});

chrome.runtime.onStartup.addListener(() => {
  void syncPlatformIntegrations();
});

chrome.action.onClicked.addListener(async () => {
  try {
    await syncPlatformIntegrations();
  } catch (error) {
    console.warn('LLM Chat Hub: could not sync platform integrations', error);
  }
  const { hubTabId } = await chrome.storage.session.get('hubTabId');
  if (hubTabId) {
    try {
      await chrome.tabs.update(hubTabId, { active: true });
      return;
    } catch {
      // The remembered tab was closed; fall through and open a new one.
    }
  }
  const tab = await chrome.tabs.create({ url: chrome.runtime.getURL('src/hub.html') });
  await chrome.storage.session.set({ hubTabId: tab.id });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'LLMHUB_SYNC') {
    syncPlatformIntegrations()
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }
  return undefined;
});

async function getPlatforms() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const custom = stored?.[STORAGE_KEY]?.customPlatforms;
  return [...PLATFORMS, ...(Array.isArray(custom) ? custom : [])];
}

function originPatterns(platforms) {
  const patterns = new Set();
  for (const platform of platforms) {
    try {
      const url = new URL(platform.url);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      patterns.add(`${url.protocol}//${url.hostname}/*`);
    } catch {
      // Ignore malformed custom URLs.
    }
  }
  return [...patterns];
}

async function syncPlatformIntegrations() {
  const platforms = await getPlatforms();
  const matches = originPatterns(platforms);

  const registered = await chrome.scripting.getRegisteredContentScripts({
    ids: [CONTENT_SCRIPT_ID],
  });
  const currentMatches = registered[0]?.matches ?? [];
  const sortedCurrent = [...currentMatches].sort();
  const sortedTarget = [...matches].sort();
  const sameMatches =
    sortedCurrent.length === sortedTarget.length &&
    sortedCurrent.every((value, index) => value === sortedTarget[index]);

  if (!sameMatches) {
    if (registered.length) {
      await chrome.scripting.unregisterContentScripts({ ids: [CONTENT_SCRIPT_ID] });
    }
    if (matches.length) {
      await chrome.scripting.registerContentScripts([
        {
          id: CONTENT_SCRIPT_ID,
          matches,
          js: ['src/content.js'],
          allFrames: true,
          runAt: 'document_idle',
          persistAcrossSessions: true,
        },
      ]);
    }
  }

  const domains = [
    ...new Set(
      platforms
        .map((platform) => {
          try {
            return new URL(platform.url).hostname;
          } catch {
            return null;
          }
        })
        .filter(Boolean),
    ),
  ];

  const previous = await chrome.declarativeNetRequest.getDynamicRules();
  const addRules = domains.map((domain, index) => ({
    id: RULE_ID_BASE + index,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      responseHeaders: [
        { header: 'x-frame-options', operation: 'remove' },
        { header: 'content-security-policy', operation: 'remove' },
        { header: 'content-security-policy-report-only', operation: 'remove' },
      ],
    },
    condition: {
      urlFilter: `||${domain}^`,
      resourceTypes: ['sub_frame'],
    },
  }));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: previous.map((rule) => rule.id),
    addRules,
  });
}

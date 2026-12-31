import { COUNTRIES, PLATFORMS } from './platforms.js';

const STORAGE_KEY = 'hubState';
const THEME_ORDER = ['auto', 'light', 'dark'];
const DEFAULT_SELECTED = ['chatgpt', 'deepseek', 'mistral'];

const COUNTRY_ALIASES = {
  us: 'US',
  usa: 'US',
  america: 'US',
  'united states': 'US',
  cn: 'CN',
  china: 'CN',
  prc: 'CN',
  fr: 'FR',
  france: 'FR',
  french: 'FR',
  jp: 'JP',
  japan: 'JP',
  japanese: 'JP',
  kr: 'KR',
  korea: 'KR',
  'south korea': 'KR',
  korean: 'KR',
};

const DEFAULT_STATE = {
  theme: 'auto',
  sidebarCollapsed: true,
  panes: [],
  customPlatforms: [],
  spaces: [],
};

const elements = {
  app: document.getElementById('app'),
  sidebar: document.getElementById('sidebar'),
  collapseSidebar: document.getElementById('collapse-sidebar'),
  showSidebar: document.getElementById('show-sidebar'),
  search: document.getElementById('search'),
  platformList: document.getElementById('platform-list'),
  spaceList: document.getElementById('space-list'),
  saveSpace: document.getElementById('save-space'),
  addPlatform: document.getElementById('add-platform'),
  themeToggle: document.getElementById('theme-toggle'),
  workspaceTitle: document.getElementById('workspace-title'),
  workspaceSubtitle: document.getElementById('workspace-subtitle'),
  openAll: document.getElementById('open-all'),
  closeAll: document.getElementById('close-all'),
  workspace: document.getElementById('workspace'),
  emptyState: document.getElementById('empty-state'),
  columns: document.getElementById('columns'),
  targetPicker: document.getElementById('target-picker'),
  targetButton: document.getElementById('target-button'),
  targetButtonLabel: document.getElementById('target-button-label'),
  targetMenu: document.getElementById('target-menu'),
  targetAll: document.getElementById('target-all'),
  targetOptions: document.getElementById('target-options'),
  prompt: document.getElementById('prompt'),
  fill: document.getElementById('fill'),
  newChat: document.getElementById('new-chat'),
  send: document.getElementById('send'),
  spaceDialog: document.getElementById('space-dialog'),
  spaceForm: document.getElementById('space-form'),
  spaceName: document.getElementById('space-name'),
  spaceCancel: document.getElementById('space-cancel'),
  platformDialog: document.getElementById('platform-dialog'),
  platformForm: document.getElementById('platform-form'),
  platformName: document.getElementById('platform-name'),
  platformUrl: document.getElementById('platform-url'),
  platformVendor: document.getElementById('platform-vendor'),
  platformCountry: document.getElementById('platform-country'),
  platformCancel: document.getElementById('platform-cancel'),
  countryOptions: document.getElementById('country-options'),
  tabDialog: document.getElementById('tab-dialog'),
  tabSearch: document.getElementById('tab-search'),
  tabOptions: document.getElementById('tab-options'),
  tabCancel: document.getElementById('tab-cancel'),
  toast: document.getElementById('toast'),
};

let state = { ...DEFAULT_STATE };
let catalog = [];
let catalogById = new Map();
let saveTimer = null;
let toastTimer = null;
const bridgeReady = new Set();
const bridgeRetried = new Set();
const collapsedCountries = new Set();
// null means "all open platforms"; otherwise a set of selected tab ids.
let targetSelection = null;

init();

async function init() {
  await loadState();
  rebuildCatalog();
  applyTheme();
  applySidebar();
  populateCountryOptions();
  bindEvents();
  renderSidebar();
  renderSpaces();
  renderWorkspace();
  renderTargets();
  updateChrome();
  persist();
  notifyBackground();
}

async function loadState() {
  let stored = {};
  try {
    stored = await chrome.storage.local.get(STORAGE_KEY);
  } catch {
    stored = {};
  }
  const raw = stored?.[STORAGE_KEY] ?? {};
  const hasPanes = Array.isArray(raw.panes);
  const selected = Array.isArray(raw.selected) ? raw.selected : [...DEFAULT_SELECTED];
  state = {
    theme: THEME_ORDER.includes(raw.theme) ? raw.theme : DEFAULT_STATE.theme,
    // Existing installs migrate from the old one-platform-per-column layout;
    // fold the sidebar by default for both new and migrated state.
    sidebarCollapsed: hasPanes ? raw.sidebarCollapsed !== false : true,
    panes: hasPanes ? raw.panes : selected.map((id) => createPaneRecord(id)),
    customPlatforms: Array.isArray(raw.customPlatforms) ? raw.customPlatforms : [],
    spaces: Array.isArray(raw.spaces) ? raw.spaces : [],
  };
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createPaneRecord(platformId) {
  const tab = { id: makeId('tab'), platformId };
  return { id: makeId('pane'), tabs: [tab], activeTabId: tab.id };
}

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveState, 120);
}

function saveState() {
  saveTimer = null;
  return chrome.storage.local.set({ [STORAGE_KEY]: state }).catch(() => {});
}

async function flushPersist() {
  clearTimeout(saveTimer);
  await saveState();
}

function rebuildCatalog() {
  const validCustom = state.customPlatforms.filter(
    (platform) => platform && typeof platform.id === 'string' && typeof platform.url === 'string',
  );
  state.customPlatforms = validCustom;
  catalog = [...PLATFORMS, ...validCustom];
  catalogById = new Map(catalog.map((platform) => [platform.id, platform]));
  state.panes = normalizePanes(state.panes);
}

function normalizePanes(panes) {
  const usedTabs = new Set();
  const usedPanes = new Set();
  const result = [];
  for (const pane of Array.isArray(panes) ? panes : []) {
    if (!pane || !Array.isArray(pane.tabs)) continue;
    const tabs = [];
    for (const tab of pane.tabs) {
      if (!tab || !catalogById.has(tab.platformId)) continue;
      const id =
        typeof tab.id === 'string' && tab.id && !usedTabs.has(tab.id) ? tab.id : makeId('tab');
      usedTabs.add(id);
      tabs.push({ id, platformId: tab.platformId });
    }
    if (!tabs.length) continue;
    const id =
      typeof pane.id === 'string' && pane.id && !usedPanes.has(pane.id) ? pane.id : makeId('pane');
    usedPanes.add(id);
    const activeTabId = tabs.some((tab) => tab.id === pane.activeTabId)
      ? pane.activeTabId
      : tabs[0].id;
    result.push({ id, tabs, activeTabId });
  }
  return result;
}

async function notifyBackground() {
  // The worker reads the state from storage, so make sure a debounced save
  // cannot make it register a stale platform list.
  await flushPersist();
  try {
    await chrome.runtime.sendMessage({ type: 'LLMHUB_SYNC' });
  } catch {
    // The worker may be starting up; the next sync will catch up.
  }
}

// ── Countries ──────────────────────────────────────────────────────────────

function countryFor(platform) {
  const value = typeof platform.country === 'string' ? platform.country.trim() : '';
  const key = value.toLowerCase();
  const alias = COUNTRY_ALIASES[key];
  const known = COUNTRIES.find(
    (country) => country.code === value || country.code === alias || country.name.toLowerCase() === key,
  );
  if (known) return known;
  const name = value || 'Other';
  return { code: `custom:${name.toLowerCase()}`, name, flag: '🌐', custom: true };
}

function groupPlatforms(platforms, query) {
  const needle = query.trim().toLowerCase();
  const groups = new Map();

  for (const platform of platforms) {
    const country = countryFor(platform);
    if (needle) {
      const countryTerms = [country.name, country.code];
      for (const [alias, code] of Object.entries(COUNTRY_ALIASES)) {
        if (code === country.code) countryTerms.push(alias);
      }
      const haystack = [platform.name, platform.vendor, ...countryTerms]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) continue;
    }
    if (!groups.has(country.code)) {
      groups.set(country.code, { ...country, platforms: [] });
    }
    groups.get(country.code).platforms.push(platform);
  }

  const knownOrder = new Map(COUNTRIES.map((country, index) => [country.code, index]));
  return [...groups.values()].sort((a, b) => {
    const aIndex = knownOrder.has(a.code) ? knownOrder.get(a.code) : 999;
    const bIndex = knownOrder.has(b.code) ? knownOrder.get(b.code) : 999;
    if (aIndex !== bIndex) return aIndex - bIndex;
    return a.name.localeCompare(b.name);
  });
}

function countryFlag(country) {
  return country.flag || '🌐';
}

// ── Sidebar ────────────────────────────────────────────────────────────────

function renderSidebar() {
  const groups = groupPlatforms(catalog, elements.search.value);
  elements.platformList.replaceChildren();

  if (!groups.length) {
    const empty = document.createElement('p');
    empty.className = 'list-empty';
    empty.textContent = 'No platform matches that search.';
    elements.platformList.append(empty);
    return;
  }

  for (const group of groups) {
    elements.platformList.append(createCountryGroup(group));
  }

  const note = document.createElement('p');
  note.className = 'sign-in-note';
  note.textContent = 'Sign in on each platform once; the hub keeps your sessions.';
  elements.platformList.append(note);
}

function createCountryGroup(group) {
  const details = document.createElement('details');
  details.className = 'country-group';
  details.open = !collapsedCountries.has(group.code);
  details.addEventListener('toggle', () => {
    if (details.open) collapsedCountries.delete(group.code);
    else collapsedCountries.add(group.code);
  });

  const summary = document.createElement('summary');
  summary.className = 'country-header';

  const flag = document.createElement('span');
  flag.className = 'country-flag';
  flag.textContent = countryFlag(group);

  const name = document.createElement('span');
  name.className = 'country-name';
  name.textContent = group.name;

  const count = document.createElement('span');
  count.className = 'country-count';
  count.textContent = String(group.platforms.length);

  summary.append(flag, name, count);

  const list = document.createElement('div');
  list.className = 'country-platforms';
  for (const platform of group.platforms) {
    list.append(createPlatformRow(platform));
  }

  details.append(summary, list);
  return details;
}

function createPlatformRow(platform) {
  const isOpen = tabsForPlatform(platform.id).length > 0;
  const row = document.createElement('div');
  row.className = `platform-row${isOpen ? ' is-open' : ''}`;

  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'platform-main';
  main.title = isOpen ? `Close ${platform.name}` : `Open ${platform.name} — ${platform.vendor}`;
  main.addEventListener('click', () => {
    togglePlatform(platform.id);
    renderSidebar();
  });

  const avatar = document.createElement('span');
  avatar.className = 'platform-avatar';
  avatar.style.setProperty('--brand', platform.color || '#64748b');
  avatar.textContent = initials(platform.name);

  const meta = document.createElement('span');
  meta.className = 'platform-meta';

  const name = document.createElement('span');
  name.className = 'platform-name';
  name.textContent = platform.name;

  const vendor = document.createElement('span');
  vendor.className = 'platform-vendor';
  vendor.textContent = platform.vendor || hostnameOf(platform.url);

  meta.append(name, vendor);

  const mark = document.createElement('span');
  mark.className = 'platform-mark';
  mark.textContent = isOpen ? '✓' : '+';

  main.append(avatar, meta, mark);

  const ext = document.createElement('button');
  ext.type = 'button';
  ext.className = 'platform-ext';
  ext.title = 'Open in a new tab';
  ext.setAttribute('aria-label', `Open ${platform.name} in a new tab`);
  ext.textContent = '↗';
  ext.addEventListener('click', (event) => {
    event.stopPropagation();
    openInTab(platform.url);
  });

  row.append(main, ext);

  if (platform.custom) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'platform-remove';
    remove.title = 'Remove custom platform';
    remove.setAttribute('aria-label', `Remove ${platform.name}`);
    remove.textContent = '×';
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      removeCustomPlatform(platform.id);
    });
    row.append(remove);
  }

  return row;
}

function initials(name) {
  const words = String(name)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

// ── Spaces ─────────────────────────────────────────────────────────────────

function renderSpaces() {
  elements.spaceList.replaceChildren();

  if (!state.spaces.length) {
    const empty = document.createElement('p');
    empty.className = 'list-empty';
    empty.textContent = 'No saved spaces yet.';
    elements.spaceList.append(empty);
    return;
  }

  for (const space of state.spaces) {
    const item = document.createElement('div');
    item.className = 'space-item';

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'space-open';
    open.textContent = space.name;
    open.title = `${space.platformIds?.length ?? 0} platform(s)`;
    open.addEventListener('click', () => loadSpace(space));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'space-delete';
    remove.title = 'Delete space';
    remove.setAttribute('aria-label', `Delete ${space.name}`);
    remove.textContent = '×';
    remove.addEventListener('click', () => {
      state.spaces = state.spaces.filter((candidate) => candidate.id !== space.id);
      persist();
      renderSpaces();
    });

    item.append(open, remove);
    elements.spaceList.append(item);
  }
}

function loadSpace(space) {
  const ids = (space.platformIds || []).filter((id) => catalogById.has(id));
  state.panes = [...new Set(ids)].map((id) => createPaneRecord(id));
  renderWorkspace();
  renderSidebar();
  renderTargets();
  persist();
  showToast(`Loaded “${space.name}”.`);
}

// ── Workspace ──────────────────────────────────────────────────────────────

function allTabs() {
  const result = [];
  state.panes.forEach((pane, paneIndex) => {
    pane.tabs.forEach((tab, tabIndex) => {
      const platform = catalogById.get(tab.platformId);
      if (platform) result.push({ pane, paneIndex, tab, tabIndex, platform });
    });
  });
  return result;
}

function findPane(paneId) {
  return state.panes.find((pane) => pane.id === paneId) || null;
}

function findTab(tabId) {
  return allTabs().find((item) => item.tab.id === tabId) || null;
}

function tabsForPlatform(platformId) {
  return allTabs().filter((item) => item.platform.id === platformId);
}

function openPlatformIds() {
  return [...new Set(allTabs().map((item) => item.platform.id))];
}

function paneElement(paneId) {
  return elements.columns.querySelector(`[data-pane-id="${CSS.escape(paneId)}"]`);
}

function iframeForTab(tabId) {
  return elements.columns.querySelector(`iframe.pane-frame[data-tab-id="${CSS.escape(tabId)}"]`);
}

function activeTabForPane(pane) {
  if (!pane) return null;
  return pane.tabs.find((tab) => tab.id === pane.activeTabId) || pane.tabs[0] || null;
}

function togglePlatform(id) {
  if (tabsForPlatform(id).length) closePlatform(id);
  else openPlatform(id);
}

function openPlatform(id) {
  const platform = catalogById.get(id);
  if (!platform) return;

  const existing = tabsForPlatform(id)[0];
  if (existing) {
    activateTab(existing.pane.id, existing.tab.id);
    focusPane(existing.pane.id);
    return;
  }

  const pane = createPaneRecord(platform.id);
  state.panes.push(pane);
  elements.columns.append(createPaneElement(pane));
  updateChrome();
  renderTargets();
  persist();
  requestAnimationFrame(() => focusPane(pane.id));
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function closePlatform(id) {
  for (const { pane, tab } of tabsForPlatform(id)) {
    closeTab(pane.id, tab.id);
  }
}

function renderWorkspace() {
  elements.columns.replaceChildren();
  bridgeReady.clear();
  bridgeRetried.clear();
  for (const pane of state.panes) {
    elements.columns.append(createPaneElement(pane));
  }
  updateChrome();
}

function createPaneElement(pane) {
  const column = document.createElement('section');
  column.className = 'column';
  column.dataset.paneId = pane.id;

  const header = document.createElement('header');
  header.className = 'column-header';

  const tabs = document.createElement('div');
  tabs.className = 'pane-tabs';
  tabs.setAttribute('role', 'tablist');

  for (const tab of pane.tabs) {
    const platform = catalogById.get(tab.platformId);
    if (!platform) continue;
    tabs.append(createTabElement(pane, tab, platform));
  }

  const addTab = document.createElement('button');
  addTab.type = 'button';
  addTab.className = 'pane-add-tab';
  addTab.title = 'Add a platform tab to this pane';
  addTab.setAttribute('aria-label', 'Add tab to pane');
  addTab.textContent = '+';
  addTab.addEventListener('click', () => openTabDialog(pane.id));
  tabs.append(addTab);

  const actions = document.createElement('div');
  actions.className = 'column-actions';

  const reload = makeColumnAction('↻', 'Reload', () => {
    const tab = activeTabForPane(pane);
    if (!tab) return;
    const platform = catalogById.get(tab.platformId);
    const iframe = iframeForTab(tab.id);
    if (!platform || !iframe) return;
    bridgeReady.delete(tab.id);
    bridgeRetried.delete(tab.id);
    setTabStatus(tab.id, 'loading', 'Reloading…');
    iframe.src = platform.url;
  });
  const external = makeColumnAction('↗', 'Open in a new tab', () => {
    const tab = activeTabForPane(pane);
    const platform = tab && catalogById.get(tab.platformId);
    if (platform) openInTab(platform.url);
  });
  actions.append(reload, external);

  header.append(tabs, actions);

  const body = document.createElement('div');
  body.className = 'column-body';
  for (const tab of pane.tabs) {
    const platform = catalogById.get(tab.platformId);
    if (!platform) continue;
    body.append(createTabFrame(tab, platform));
  }

  column.append(header, body);
  syncPaneSelection(pane, column);
  return column;
}

function createTabElement(pane, tab, platform) {
  const item = document.createElement('div');
  item.className = 'pane-tab';
  item.dataset.tabId = tab.id;

  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'pane-tab-main';
  main.setAttribute('role', 'tab');
  main.title = `${platform.name}${platform.vendor ? ` — ${platform.vendor}` : ''}`;
  main.addEventListener('click', () => activateTab(pane.id, tab.id));

  const avatar = document.createElement('span');
  avatar.className = 'tab-avatar';
  avatar.style.setProperty('--brand', platform.color || '#64748b');
  avatar.textContent = initials(platform.name);

  const name = document.createElement('span');
  name.className = 'tab-name';
  name.textContent = platform.name;

  const status = document.createElement('span');
  status.className = 'status-dot';
  status.dataset.status = 'loading';
  status.title = 'Loading…';

  main.append(avatar, name, status);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'pane-tab-close';
  close.title = `Close ${platform.name}`;
  close.setAttribute('aria-label', `Close ${platform.name}`);
  close.textContent = '×';
  close.addEventListener('click', (event) => {
    event.stopPropagation();
    closeTab(pane.id, tab.id);
  });

  item.append(main, close);
  return item;
}

function createTabFrame(tab, platform) {
  const iframe = document.createElement('iframe');
  iframe.className = 'pane-frame';
  iframe.dataset.tabId = tab.id;
  iframe.src = platform.url;
  iframe.title = `${platform.name} — ${platform.vendor || ''}`;
  iframe.allow = 'clipboard-read; clipboard-write; microphone; camera; fullscreen';
  iframe.referrerPolicy = 'no-referrer-when-downgrade';
  iframe.addEventListener('load', () => handshakeBridge(tab.id, iframe, platform.url));
  return iframe;
}

function syncPaneSelection(pane, column = paneElement(pane.id)) {
  if (!column) return;
  const activeId = pane.tabs.some((tab) => tab.id === pane.activeTabId)
    ? pane.activeTabId
    : pane.tabs[0]?.id;
  if (activeId && pane.activeTabId !== activeId) pane.activeTabId = activeId;

  for (const tabElement of column.querySelectorAll('.pane-tab')) {
    const active = tabElement.dataset.tabId === activeId;
    tabElement.classList.toggle('is-active', active);
    tabElement.querySelector('.pane-tab-main')?.setAttribute('aria-selected', String(active));
  }
  for (const frame of column.querySelectorAll('iframe.pane-frame')) {
    frame.classList.toggle('is-inactive', frame.dataset.tabId !== activeId);
  }
}

function activateTab(paneId, tabId) {
  const pane = findPane(paneId);
  if (!pane || !pane.tabs.some((tab) => tab.id === tabId)) return;
  if (pane.activeTabId === tabId) return;
  pane.activeTabId = tabId;
  syncPaneSelection(pane);
  persist();
}

function addPlatformToPane(paneId, platformId) {
  const pane = findPane(paneId);
  const platform = catalogById.get(platformId);
  if (!pane || !platform) return;

  const tab = { id: makeId('tab'), platformId };
  pane.tabs.push(tab);
  pane.activeTabId = tab.id;

  const column = paneElement(paneId);
  if (column) {
    const tabs = column.querySelector('.pane-tabs');
    const addButton = tabs?.querySelector('.pane-add-tab');
    const tabElement = createTabElement(pane, tab, platform);
    if (tabs && addButton) tabs.insertBefore(tabElement, addButton);
    else tabs?.append(tabElement);
    column.querySelector('.column-body')?.append(createTabFrame(tab, platform));
    syncPaneSelection(pane, column);
  }

  updateChrome();
  renderTargets();
  persist();
  requestAnimationFrame(() => focusPane(pane.id));
}

function closeTab(paneId, tabId) {
  const pane = findPane(paneId);
  if (!pane) return;
  const index = pane.tabs.findIndex((tab) => tab.id === tabId);
  if (index < 0) return;

  bridgeReady.delete(tabId);
  bridgeRetried.delete(tabId);
  pane.tabs.splice(index, 1);

  const column = paneElement(paneId);
  column
    ?.querySelector(`.pane-tab[data-tab-id="${CSS.escape(tabId)}"]`)
    ?.remove();
  iframeForTab(tabId)?.remove();

  if (!pane.tabs.length) {
    state.panes = state.panes.filter((candidate) => candidate.id !== paneId);
    column?.remove();
  } else if (pane.activeTabId === tabId) {
    pane.activeTabId = pane.tabs[Math.min(index, pane.tabs.length - 1)].id;
    syncPaneSelection(pane, column);
  }

  updateChrome();
  renderTargets();
  renderSidebar();
  persist();
}

let tabDialogPaneId = null;

function openTabDialog(paneId) {
  tabDialogPaneId = paneId;
  elements.tabSearch.value = '';
  renderTabOptions('');
  elements.tabDialog.showModal();
  elements.tabSearch.focus();
}

function renderTabOptions(query) {
  elements.tabOptions.replaceChildren();

  const groups = groupPlatforms(catalog, query);

  if (!groups.length) {
    const empty = document.createElement('p');
    empty.className = 'list-empty';
    empty.textContent = 'No platform matches that search.';
    elements.tabOptions.append(empty);
    return;
  }

  for (const group of groups) {
    const header = document.createElement('div');
    header.className = 'tab-country';
    header.setAttribute('role', 'presentation');

    const flag = document.createElement('span');
    flag.className = 'country-flag';
    flag.textContent = countryFlag(group);

    const name = document.createElement('span');
    name.className = 'country-name';
    name.textContent = group.name;

    const count = document.createElement('span');
    count.className = 'country-count';
    count.textContent = String(group.platforms.length);

    header.append(flag, name, count);
    elements.tabOptions.append(header);

    for (const platform of group.platforms) {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'tab-option';
      option.addEventListener('click', () => {
        if (tabDialogPaneId) addPlatformToPane(tabDialogPaneId, platform.id);
        elements.tabDialog.close();
      });

      const avatar = document.createElement('span');
      avatar.className = 'platform-avatar';
      avatar.style.setProperty('--brand', platform.color || '#64748b');
      avatar.textContent = initials(platform.name);

      const meta = document.createElement('span');
      meta.className = 'platform-meta';
      const name = document.createElement('span');
      name.className = 'platform-name';
      name.textContent = platform.name;
      const vendor = document.createElement('span');
      vendor.className = 'platform-vendor';
      vendor.textContent = platform.vendor || hostnameOf(platform.url);
      meta.append(name, vendor);

      option.append(avatar, meta);
      elements.tabOptions.append(option);
    }
  }
}

function handshakeBridge(tabId, iframe, url) {
  bridgeReady.delete(tabId);
  setTabStatus(tabId, 'ready', 'Loaded');

  const ping = () => {
    try {
      iframe.contentWindow?.postMessage({ source: 'llmchathub', type: 'LLMHUB_PING' }, '*');
    } catch {
      // The frame is not reachable yet.
    }
  };
  ping();
  setTimeout(ping, 700);

  // A tab created right after a new platform origin was registered can miss
  // the dynamically injected bridge. Reload it once; the registration is in
  // place by then, so the retry always gets the script.
  setTimeout(() => {
    if (bridgeReady.has(tabId) || !iframe.isConnected) return;
    if (bridgeRetried.has(tabId)) {
      setTabStatus(tabId, 'error', 'No answer from the prompt bridge. Reload the tab to try again.');
      return;
    }
    bridgeRetried.add(tabId);
    iframe.src = url;
  }, 2500);
}

function makeColumnAction(label, title, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'column-action';
  button.title = title;
  button.setAttribute('aria-label', title);
  button.textContent = label;
  button.addEventListener('click', handler);
  return button;
}

function focusPane(paneId) {
  const column = paneElement(paneId);
  if (!column) return;
  column.classList.remove('flash');
  requestAnimationFrame(() => column.classList.add('flash'));
}

function setTabStatus(tabId, status, detail) {
  const tab = elements.columns.querySelector(`.pane-tab[data-tab-id="${CSS.escape(tabId)}"]`);
  const dot = tab?.querySelector('.status-dot');
  if (!dot) return;
  dot.dataset.status = status;
  dot.title = detail || status;
}

function openInTab(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function closeAllPlatforms() {
  if (!allTabs().length) return;
  state.panes = [];
  bridgeReady.clear();
  bridgeRetried.clear();
  elements.columns.replaceChildren();
  updateChrome();
  renderTargets();
  renderSidebar();
  persist();
}

// ── Composer ───────────────────────────────────────────────────────────────

function targetTabIds() {
  const open = allTabs();
  if (targetSelection === null) return open.map((item) => item.tab.id);
  return open.filter((item) => targetSelection.has(item.tab.id)).map((item) => item.tab.id);
}

function dispatchPrompt(submit) {
  const text = elements.prompt.value.trim();
  if (!text) {
    showToast('Type a prompt first.');
    elements.prompt.focus();
    return;
  }

  const ids = targetTabIds();
  if (!allTabs().length) {
    showToast('Open at least one platform first.');
    return;
  }
  if (!ids.length) {
    showToast('Select at least one platform in Send to.');
    return;
  }
  let sent = 0;

  for (const id of ids) {
    const iframe = iframeForTab(id);
    if (!iframe?.contentWindow) continue;

    setTabStatus(id, 'sent', 'Waiting for the page…');
    try {
      iframe.contentWindow.postMessage(
        { source: 'llmchathub', type: submit ? 'LLMHUB_SEND' : 'LLMHUB_FILL', text },
        '*',
      );
      sent += 1;
    } catch {
      setTabStatus(id, 'error', 'Could not reach the frame');
    }
  }

  if (!sent) {
    showToast('Could not reach any selected platform.');
    return;
  }

  showToast(
    submit
      ? `Sent to ${sent} platform${sent === 1 ? '' : 's'}.`
      : `Filled ${sent} composer${sent === 1 ? '' : 's'}.`,
  );
  if (submit) {
    elements.prompt.value = '';
    autoGrow();
  }
}

function dispatchNewThread() {
  const ids = targetTabIds();
  if (!allTabs().length) {
    showToast('Open at least one platform first.');
    return;
  }
  if (!ids.length) {
    showToast('Select at least one platform in Send to.');
    return;
  }
  let count = 0;

  for (const id of ids) {
    const found = findTab(id);
    const iframe = iframeForTab(id);
    if (!found || !iframe) continue;
    bridgeReady.delete(id);
    bridgeRetried.delete(id);
    setTabStatus(id, 'loading', 'Starting a new thread…');
    iframe.src = found.platform.url;
    count += 1;
  }

  if (!count) {
    showToast('Open at least one platform first.');
    return;
  }
  showToast(`Started a new thread in ${count} chat${count === 1 ? '' : 's'}.`);
}

function handleFrameMessage(event) {
  const data = event.data;
  if (!data || data.source !== 'llmchathub-frame') return;

  for (const iframe of elements.columns.querySelectorAll('iframe.pane-frame')) {
    if (iframe.contentWindow !== event.source) continue;
    const id = iframe.dataset.tabId;
    if (!id) return;
    const action = data.action || 'send';
    bridgeReady.add(id);

    if (data.ok) {
      setTabStatus(id, action === 'LLMHUB_PING' ? 'ready' : 'ok', data.detail || 'Done');
    } else {
      setTabStatus(id, 'error', data.detail || 'The page did not accept the prompt');
      if (action !== 'LLMHUB_PING') {
        const platform = findTab(id)?.platform;
        showToast(`${platform?.name || 'Platform'}: ${data.detail || 'could not fill the prompt'}`);
      }
    }
    return;
  }
}

function autoGrow() {
  elements.prompt.style.height = 'auto';
  elements.prompt.style.height = `${Math.min(elements.prompt.scrollHeight, 160)}px`;
}

function renderTargets() {
  const open = allTabs();
  const openIds = new Set(open.map((item) => item.tab.id));

  if (targetSelection !== null) {
    targetSelection = new Set([...targetSelection].filter((id) => openIds.has(id)));
    if (targetSelection.size === openIds.size) targetSelection = null;
  }

  const platformCounts = new Map();
  for (const { platform } of open) {
    platformCounts.set(platform.id, (platformCounts.get(platform.id) || 0) + 1);
  }

  elements.targetOptions.replaceChildren();

  for (const { paneIndex, tab, platform } of open) {
    const option = document.createElement('label');
    option.className = 'target-option';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.tabId = tab.id;
    input.checked = targetSelection === null || targetSelection.has(tab.id);
    input.addEventListener('change', () => toggleTargetTab(tab.id, input.checked));

    const avatar = document.createElement('span');
    avatar.className = 'platform-avatar';
    avatar.style.setProperty('--brand', platform.color || '#64748b');
    avatar.textContent = initials(platform.name);

    const meta = document.createElement('span');
    meta.className = 'platform-meta';

    const name = document.createElement('span');
    name.className = 'platform-name';
    name.textContent = platform.name;

    const detail = document.createElement('span');
    detail.className = 'platform-vendor';
    const showPane = state.panes.length > 1 || (platformCounts.get(platform.id) || 0) > 1;
    detail.textContent = [platform.vendor || hostnameOf(platform.url), showPane ? `Pane ${paneIndex + 1}` : '']
      .filter(Boolean)
      .join(' · ');

    meta.append(name, detail);
    option.append(input, avatar, meta);
    elements.targetOptions.append(option);
  }

  const selectedCount = targetSelection === null ? open.length : targetSelection.size;
  elements.targetAll.checked = targetSelection === null;
  elements.targetAll.indeterminate =
    targetSelection !== null && selectedCount > 0 && selectedCount < open.length;
  updateTargetLabel(open);
}

function updateTargetLabel(open = allTabs()) {
  if (targetSelection === null) {
    elements.targetButtonLabel.textContent = 'All open platforms';
  } else {
    const selected = open.filter((item) => targetSelection.has(item.tab.id));
    if (!selected.length) elements.targetButtonLabel.textContent = 'No platforms selected';
    else if (selected.length === 1) elements.targetButtonLabel.textContent = selected[0].platform.name;
    else elements.targetButtonLabel.textContent = `${selected.length} platforms selected`;
  }
  elements.targetButton.title = elements.targetButtonLabel.textContent;
}

function toggleTargetTab(tabId, checked) {
  const openIds = allTabs().map((item) => item.tab.id);
  if (targetSelection === null) targetSelection = new Set(openIds);
  if (checked) targetSelection.add(tabId);
  else targetSelection.delete(tabId);
  if (targetSelection.size === openIds.length) targetSelection = null;
  renderTargets();
}

function setTargetMenuOpen(open) {
  elements.targetMenu.hidden = !open;
  elements.targetButton.setAttribute('aria-expanded', String(open));
}

function updateChrome() {
  const count = allTabs().length;
  const paneCount = state.panes.length;
  const paneSuffix =
    count > 0 ? ` · ${paneCount} pane${paneCount === 1 ? '' : 's'}` : '';
  elements.workspaceSubtitle.textContent = `${count} platform${count === 1 ? '' : 's'} open${paneSuffix}`;
  elements.emptyState.classList.toggle('hidden', count > 0);
  elements.openAll.disabled = count === 0;
  elements.closeAll.disabled = count === 0;
  elements.targetButton.disabled = count === 0;
  if (count === 0) setTargetMenuOpen(false);
  elements.fill.disabled = count === 0;
  elements.newChat.disabled = count === 0;
  elements.send.disabled = count === 0;
}

// ── Custom platforms ───────────────────────────────────────────────────────

async function addCustomPlatform(event) {
  event.preventDefault();

  const name = elements.platformName.value.trim();
  const rawUrl = elements.platformUrl.value.trim();
  const vendor = elements.platformVendor.value.trim();
  const country = elements.platformCountry.value.trim();

  if (!name || !rawUrl) return;

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    showToast('Enter a valid URL, for example https://example.com/chat.');
    elements.platformUrl.focus();
    return;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    showToast('Only http and https URLs are supported.');
    return;
  }

  const platform = {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    vendor: vendor || parsed.hostname,
    country: country || 'Other',
    url: parsed.href,
    color: colorFromString(name),
    custom: true,
  };

  state.customPlatforms.push(platform);
  rebuildCatalog();
  persist();
  elements.platformDialog.close();
  elements.platformForm.reset();

  await notifyBackground();
  openPlatform(platform.id);
  renderSidebar();
  renderTargets();
  updateChrome();
  showToast(`Added ${platform.name}.`);
}

function removeCustomPlatform(id) {
  closePlatform(id);
  state.customPlatforms = state.customPlatforms.filter((platform) => platform.id !== id);
  rebuildCatalog();
  persist();
  renderSidebar();
  renderTargets();
  updateChrome();
  notifyBackground();
  showToast('Custom platform removed.');
}

function colorFromString(value) {
  const palette = ['#2563eb', '#7c3aed', '#db2777', '#ea580c', '#0891b2', '#16a34a', '#475569'];
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) % 997;
  return palette[hash % palette.length];
}

// ── Theme, sidebar and dialogs ─────────────────────────────────────────────

function applyTheme() {
  if (state.theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = state.theme;
  elements.themeToggle.textContent = `Theme: ${state.theme}`;
}

function cycleTheme() {
  const index = THEME_ORDER.indexOf(state.theme);
  state.theme = THEME_ORDER[(index + 1) % THEME_ORDER.length];
  applyTheme();
  persist();
}

function applySidebar() {
  const collapsed = Boolean(state.sidebarCollapsed);
  elements.app.classList.toggle('sidebar-collapsed', collapsed);
  elements.showSidebar.classList.toggle('hidden', !collapsed);
}

function toggleSidebar() {
  state.sidebarCollapsed = !state.sidebarCollapsed;
  applySidebar();
  persist();
}

function populateCountryOptions() {
  elements.countryOptions.replaceChildren();
  for (const country of COUNTRIES) {
    const option = document.createElement('option');
    option.value = country.name;
    option.label = `${country.flag} ${country.name}`;
    elements.countryOptions.append(option);
  }
  const other = document.createElement('option');
  other.value = 'Other';
  elements.countryOptions.append(other);
}

function openSpaceDialog() {
  if (!allTabs().length) {
    showToast('Open some platforms before saving a space.');
    return;
  }
  elements.spaceName.value = '';
  elements.spaceDialog.showModal();
  elements.spaceName.focus();
}

function saveSpace(event) {
  event.preventDefault();
  const name = elements.spaceName.value.trim();
  if (!name) return;

  if (state.spaces.length >= 50) state.spaces.shift();
  state.spaces.push({
    id: `space-${Date.now().toString(36)}`,
    name,
    platformIds: openPlatformIds(),
  });
  persist();
  renderSpaces();
  elements.spaceDialog.close();
  showToast(`Saved “${name}”.`);
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove('show'), 3200);
}

// ── Events ─────────────────────────────────────────────────────────────────

function bindEvents() {
  elements.search.addEventListener('input', renderSidebar);
  elements.collapseSidebar.addEventListener('click', toggleSidebar);
  elements.showSidebar.addEventListener('click', toggleSidebar);
  elements.themeToggle.addEventListener('click', cycleTheme);
  elements.saveSpace.addEventListener('click', openSpaceDialog);
  elements.addPlatform.addEventListener('click', () => {
    elements.platformForm.reset();
    elements.platformDialog.showModal();
    elements.platformName.focus();
  });

  elements.spaceForm.addEventListener('submit', saveSpace);
  elements.spaceCancel.addEventListener('click', () => elements.spaceDialog.close());
  elements.platformForm.addEventListener('submit', addCustomPlatform);
  elements.platformCancel.addEventListener('click', () => elements.platformDialog.close());

  for (const dialog of [elements.spaceDialog, elements.platformDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  elements.prompt.addEventListener('input', autoGrow);
  elements.prompt.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      dispatchPrompt(true);
    }
  });
  elements.send.addEventListener('click', () => dispatchPrompt(true));
  elements.fill.addEventListener('click', () => dispatchPrompt(false));
  elements.newChat.addEventListener('click', dispatchNewThread);

  elements.targetButton.addEventListener('click', () => {
    setTargetMenuOpen(elements.targetMenu.hidden);
  });
  elements.targetAll.addEventListener('change', () => {
    targetSelection = elements.targetAll.checked ? null : new Set();
    renderTargets();
  });
  elements.targetPicker.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setTargetMenuOpen(false);
      elements.targetButton.focus();
    }
  });
  document.addEventListener('mousedown', (event) => {
    if (!elements.targetPicker.contains(event.target)) setTargetMenuOpen(false);
  });

  elements.tabSearch.addEventListener('input', () => renderTabOptions(elements.tabSearch.value));
  elements.tabCancel.addEventListener('click', () => elements.tabDialog.close());
  elements.tabDialog.addEventListener('click', (event) => {
    if (event.target === elements.tabDialog) elements.tabDialog.close();
  });

  elements.openAll.addEventListener('click', () => {
    for (const id of openPlatformIds()) {
      const platform = catalogById.get(id);
      if (platform) chrome.tabs.create({ url: platform.url }).catch(() => {});
    }
  });
  elements.closeAll.addEventListener('click', closeAllPlatforms);

  window.addEventListener('message', handleFrameMessage);
}

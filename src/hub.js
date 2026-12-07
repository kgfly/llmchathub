import { COUNTRIES, PLATFORMS } from './platforms.js';

const STORAGE_KEY = 'hubState';
const DEFAULT_COLUMN_WIDTH = 420;
const MIN_COLUMN_WIDTH = 300;
const MAX_COLUMN_WIDTH = 1200;
const THEME_ORDER = ['auto', 'light', 'dark'];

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
  sidebarCollapsed: false,
  selected: ['chatgpt', 'deepseek', 'mistral'],
  customPlatforms: [],
  spaces: [],
  widths: {},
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
  target: document.getElementById('target'),
  prompt: document.getElementById('prompt'),
  fill: document.getElementById('fill'),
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
  state = {
    ...DEFAULT_STATE,
    ...raw,
    theme: THEME_ORDER.includes(raw.theme) ? raw.theme : DEFAULT_STATE.theme,
    selected: Array.isArray(raw.selected) ? raw.selected : [...DEFAULT_STATE.selected],
    customPlatforms: Array.isArray(raw.customPlatforms) ? raw.customPlatforms : [],
    spaces: Array.isArray(raw.spaces) ? raw.spaces : [],
    widths: raw.widths && typeof raw.widths === 'object' ? raw.widths : {},
  };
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
  state.selected = [...new Set(state.selected)].filter((id) => catalogById.has(id));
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
  const isOpen = state.selected.includes(platform.id);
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
  state.selected = [...new Set(ids)];
  renderWorkspace();
  renderSidebar();
  renderTargets();
  updateChrome();
  persist();
  showToast(`Loaded “${space.name}”.`);
}

// ── Workspace ──────────────────────────────────────────────────────────────

function togglePlatform(id) {
  if (state.selected.includes(id)) closePlatform(id);
  else openPlatform(id);
}

function openPlatform(id) {
  const platform = catalogById.get(id);
  if (!platform) return;

  if (state.selected.includes(id)) {
    focusColumn(id);
    return;
  }

  state.selected.push(id);
  elements.columns.append(createColumn(platform));
  updateChrome();
  renderTargets();
  persist();
  requestAnimationFrame(() => focusColumn(id));
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function closePlatform(id) {
  bridgeReady.delete(id);
  bridgeRetried.delete(id);
  state.selected = state.selected.filter((candidate) => candidate !== id);
  columnElement(id)?.remove();
  delete state.widths[id];
  updateChrome();
  renderTargets();
  persist();
}

function renderWorkspace() {
  elements.columns.replaceChildren();
  for (const id of state.selected) {
    const platform = catalogById.get(id);
    if (platform) elements.columns.append(createColumn(platform));
  }
  updateChrome();
}

function createColumn(platform) {
  const column = document.createElement('section');
  column.className = 'column';
  column.dataset.platformId = platform.id;
  column.style.width = `${clampWidth(state.widths[platform.id] || DEFAULT_COLUMN_WIDTH)}px`;

  const header = document.createElement('header');
  header.className = 'column-header';

  const avatar = document.createElement('span');
  avatar.className = 'column-avatar';
  avatar.style.setProperty('--brand', platform.color || '#64748b');
  avatar.textContent = initials(platform.name);

  const title = document.createElement('span');
  title.className = 'column-title';

  const name = document.createElement('span');
  name.className = 'column-name';
  name.textContent = platform.name;

  const vendor = document.createElement('span');
  vendor.className = 'column-vendor';
  vendor.textContent = platform.vendor || '';

  title.append(name, vendor);

  const flag = document.createElement('span');
  flag.className = 'column-flag';
  flag.title = countryFor(platform).name;
  flag.textContent = countryFlag(countryFor(platform));

  const status = document.createElement('span');
  status.className = 'status-dot';
  status.dataset.status = 'loading';
  status.title = 'Loading…';

  const actions = document.createElement('div');
  actions.className = 'column-actions';

  const reload = makeColumnAction('↻', 'Reload', () => {
    const iframe = column.querySelector('iframe');
    if (iframe) {
      setColumnStatus(platform.id, 'loading', 'Reloading…');
      iframe.src = platform.url;
    }
  });
  const external = makeColumnAction('↗', 'Open in a new tab', () => openInTab(platform.url));
  const close = makeColumnAction('×', 'Close', () => {
    closePlatform(platform.id);
    renderSidebar();
  });
  close.classList.add('close');
  actions.append(reload, external, close);

  header.append(avatar, title, flag, status, actions);

  const iframe = document.createElement('iframe');
  iframe.src = platform.url;
  iframe.title = `${platform.name} — ${platform.vendor}`;
  iframe.allow = 'clipboard-read; clipboard-write; microphone; camera; fullscreen';
  iframe.referrerPolicy = 'no-referrer-when-downgrade';
  iframe.addEventListener('load', () => {
    bundleBridge(platform.id, iframe, platform.url);
  });

  const resizer = document.createElement('div');
  resizer.className = 'column-resizer';
  resizer.title = 'Drag to resize';
  resizer.addEventListener('pointerdown', (event) => startResize(event, column, platform.id));

  column.append(header, iframe, resizer);
  return column;
}

function handshakeBridge(id, iframe, url) {
  bridgeReady.delete(id);
  setColumnStatus(id, 'ready', 'Loaded');

  const ping = () => {
    try {
      iframe.contentWindow?.postMessage({ source: 'llmchathub', type: 'LLMHUB_PING' }, '*');
    } catch {
      // The frame is not reachable yet.
    }
  };
  ping();
  setTimeout(ping, 700);

  // A column created right after a new platform origin was registered can miss
  // the dynamically injected bridge. Reload it once; the registration is in
  // place by then, so the retry always gets the script.
  setTimeout(() => {
    if (bridgeReady.has(id) || !iframe.isConnected) return;
    if (bridgeRetried.has(id)) {
      setColumnStatus(id, 'error', 'No answer from the prompt bridge. Reload the column to try again.');
      return;
    }
    bridgeRetried.add(id);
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

function columnElement(id) {
  return elements.columns.querySelector(`[data-platform-id="${CSS.escape(id)}"]`);
}

function clampWidth(width) {
  const value = Number(width);
  if (!Number.isFinite(value)) return DEFAULT_COLUMN_WIDTH;
  return Math.min(Math.max(value, MIN_COLUMN_WIDTH), MAX_COLUMN_WIDTH);
}

function startResize(event, column, platformId) {
  event.preventDefault();
  const resizer = event.currentTarget;
  const startX = event.clientX;
  const startWidth = column.getBoundingClientRect().width;
  resizer.classList.add('dragging');
  resizer.setPointerCapture?.(event.pointerId);

  const onMove = (moveEvent) => {
    const width = clampWidth(startWidth + moveEvent.clientX - startX);
    column.style.width = `${Math.round(width)}px`;
  };

  const onEnd = () => {
    resizer.classList.remove('dragging');
    resizer.removeEventListener('pointermove', onMove);
    resizer.removeEventListener('pointerup', onEnd);
    resizer.removeEventListener('pointercancel', onEnd);
    state.widths[platformId] = Math.round(column.getBoundingClientRect().width);
    persist();
  };

  resizer.addEventListener('pointermove', onMove);
  resizer.addEventListener('pointerup', onEnd);
  resizer.addEventListener('pointercancel', onEnd);
}

function focusColumn(id) {
  const column = columnElement(id);
  if (!column) return;
  column.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  column.classList.remove('flash');
  requestAnimationFrame(() => column.classList.add('flash'));
}

function setColumnStatus(id, status, detail) {
  const column = columnElement(id);
  if (!column) return;
  const dot = column.querySelector('.status-dot');
  if (!dot) return;
  dot.dataset.status = status;
  dot.title = detail || status;
}

function openInTab(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function closeAllPlatforms() {
  if (!state.selected.length) return;
  state.selected = [];
  elements.columns.replaceChildren();
  updateChrome();
  renderTargets();
  renderSidebar();
  persist();
}

// ── Composer ───────────────────────────────────────────────────────────────

function dispatchPrompt(submit) {
  const text = elements.prompt.value.trim();
  if (!text) {
    showToast('Type a prompt first.');
    elements.prompt.focus();
    return;
  }

  const target = elements.target.value;
  const ids = target === 'all' ? [...state.selected] : [target];
  let sent = 0;

  for (const id of ids) {
    const column = columnElement(id);
    const iframe = column?.querySelector('iframe');
    if (!iframe?.contentWindow) continue;

    setColumnStatus(id, 'sent', 'Waiting for the page…');
    try {
      iframe.contentWindow.postMessage(
        { source: 'llmchathub', type: submit ? 'LLMHUB_SEND' : 'LLMHUB_FILL', text },
        '*',
      );
      sent += 1;
    } catch {
      setColumnStatus(id, 'error', 'Could not reach the frame');
    }
  }

  if (!sent) {
    showToast('Open at least one platform first.');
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

function handleFrameMessage(event) {
  const data = event.data;
  if (!data || data.source !== 'llmchathub-frame') return;

  for (const iframe of elements.columns.querySelectorAll('iframe')) {
    if (iframe.contentWindow !== event.source) continue;
    const column = iframe.closest('.column');
    if (!column) return;
    const id = column.dataset.platformId;
    const action = data.action || 'send';
    bridgeReady.add(id);

    if (data.ok) {
      setColumnStatus(id, action === 'LLMHUB_PING' ? 'ready' : 'ok', data.detail || 'Done');
    } else {
      setColumnStatus(id, 'error', data.detail || 'The page did not accept the prompt');
      if (action !== 'LLMHUB_PING') {
        const platform = catalogById.get(id);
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
  const current = elements.target.value;
  elements.target.replaceChildren(new Option('All open platforms', 'all'));

  for (const id of state.selected) {
    const platform = catalogById.get(id);
    if (!platform) continue;
    elements.target.append(new Option(`${platform.name} — ${platform.vendor || ''}`, id));
  }

  const stillThere = [...elements.target.options].some((option) => option.value === current);
  elements.target.value = stillThere ? current : 'all';
}

function updateChrome() {
  const count = state.selected.length;
  elements.workspaceSubtitle.textContent = `${count} platform${count === 1 ? '' : 's'} open`;
  elements.emptyState.classList.toggle('hidden', count > 0);
  elements.openAll.disabled = count === 0;
  elements.closeAll.disabled = count === 0;
  elements.fill.disabled = count === 0;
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
  if (!state.selected.length) {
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
    platformIds: [...state.selected],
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

  elements.openAll.addEventListener('click', () => {
    for (const id of state.selected) {
      const platform = catalogById.get(id);
      if (platform) chrome.tabs.create({ url: platform.url }).catch(() => {});
    }
  });
  elements.closeAll.addEventListener('click', closeAllPlatforms);

  window.addEventListener('message', handleFrameMessage);
}

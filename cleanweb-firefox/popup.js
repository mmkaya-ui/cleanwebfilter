// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb - Popup Controller (Desktop & Mobile)
 * Promise-first via CleanWebShared.extApi; zero callback issues, zero badge race conditions.
 */

document.addEventListener('DOMContentLoaded', async () => {
  const {
    normalizeSettings,
    isDefaultExcluded,
    findMatchingWhitelistEntry,
    detectDefaultLanguage,
    extApi
  } = CleanWebShared;

  const langGroup = document.getElementById('langGroup');
  const versionPill = document.getElementById('versionPill') || document.querySelector('.version-pill');
  if (versionPill) {
    let manifestVersion = '';
    try {
      manifestVersion = extApi.raw?.runtime?.getManifest?.()?.version || '';
    } catch (e) {}
    if (manifestVersion) {
      versionPill.textContent = `v${manifestVersion}`;
      versionPill.hidden = false;
    } else {
      versionPill.textContent = '';
      versionPill.hidden = true;
    }
  }
  const openManualPopupBtn = document.getElementById('openManualPopupBtn');
  const openOptionsBtn = document.getElementById('openOptionsBtn');
  const openOptionsBigBtn = document.getElementById('openOptionsBigBtn');
  const reloadBtn = document.getElementById('reloadBtn');

  const heroCard = document.getElementById('heroCard');
  const heroTitle = document.getElementById('heroTitle');
  const heroIconShield = document.getElementById('heroIconShield');
  const heroIconBolt = document.getElementById('heroIconBolt');
  const statusBadge = document.getElementById('statusBadge');
  const masterStatusText = document.getElementById('masterStatusText');
  const masterToggle = document.getElementById('masterToggle');

  const pageCountElem = document.getElementById('pageCount');
  const totalCountElem = document.getElementById('totalCount');

  const currentSiteElem = document.getElementById('currentSite');
  const siteSubText = document.getElementById('siteSubText');
  const siteToggleLabel = document.getElementById('siteToggleLabel');
  const siteWhitelistToggle = document.getElementById('siteWhitelistToggle');
  const siteExclusionNotice = document.getElementById('siteExclusionNotice');
  const siteNoticeText = document.getElementById('siteNoticeText');

  const filterModeGroup = document.getElementById('filterModeGroup');
  const preserveFirstRow = document.getElementById('preserveFirstRow');
  const preserveFirstToggle = document.getElementById('preserveFirstToggle');
  const censorCharRow = document.getElementById('censorCharRow');
  const censorCharGroup = document.getElementById('censorCharGroup');
  const muteAudioToggle = document.getElementById('muteAudioToggle');

  let state = {
    lang: detectDefaultLanguage(),
    settings: normalizeSettings({}),
    currentHost: '',
    activeTabId: null,
    isDefaultAI: false,
    isTurboActive: false,
    isInternalPage: false
  };

  function setGroupSelection(groupEl, attr, value) {
    if (!groupEl) return;
    groupEl.querySelectorAll('.m3-seg-btn').forEach((btn) => {
      const selected = btn.getAttribute(attr) === value;
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      btn.classList.toggle('selected', selected);
    });
  }

  function renderHeroState() {
    const enabled = state.settings.enabled;
    const turbo = enabled && state.isTurboActive;

    heroCard.classList.remove('state-active', 'state-turbo', 'state-paused');
    if (turbo) {
      heroCard.classList.add('state-turbo');
      heroTitle.textContent = t('filter_status_title', state.lang);
      statusBadge.textContent = t('badge_turbo', state.lang);
      masterStatusText.textContent = t('filter_status_desc_turbo', state.lang);
      heroIconShield.hidden = true;
      heroIconBolt.hidden = false;
    } else if (enabled) {
      heroCard.classList.add('state-active');
      heroTitle.textContent = t('filter_status_title', state.lang);
      statusBadge.textContent = t('badge_active', state.lang);
      masterStatusText.textContent = t('filter_status_desc_on', state.lang);
      heroIconShield.hidden = false;
      heroIconBolt.hidden = true;
    } else {
      heroCard.classList.add('state-paused');
      heroTitle.textContent = t('filter_status_title_off', state.lang);
      statusBadge.textContent = t('badge_inactive', state.lang);
      masterStatusText.textContent = t('filter_status_desc_off', state.lang);
      heroIconShield.hidden = false;
      heroIconBolt.hidden = true;
    }
  }

  function renderSiteState() {
    if (state.isInternalPage || !state.currentHost) {
      currentSiteElem.textContent = t('site_local', state.lang);
      siteSubText.textContent = t('site_unsupported', state.lang);
      siteToggleLabel.hidden = true;
      siteExclusionNotice.hidden = true;
      return;
    }

    currentSiteElem.textContent = state.currentHost;

    if (state.isDefaultAI) {
      siteSubText.textContent = t('badge_exempt', state.lang);
      siteToggleLabel.hidden = true;
      siteNoticeText.textContent = t('ai_exclusion_notice', state.lang);
      siteExclusionNotice.hidden = false;
      return;
    }

    siteToggleLabel.hidden = false;
    siteSubText.textContent = t('disable_on_this_site', state.lang);

    const matchedRule = findMatchingWhitelistEntry(state.currentHost, state.settings.whitelistedDomains);
    siteWhitelistToggle.checked = Boolean(matchedRule);

    if (matchedRule && matchedRule !== state.currentHost) {
      siteNoticeText.textContent = `${t('parent_whitelist_notice', state.lang)} ${matchedRule}`;
      siteExclusionNotice.hidden = false;
    } else {
      siteExclusionNotice.hidden = true;
    }
  }

  function renderFilterModeControls() {
    const mode = state.settings.filterMode;
    const isCensor = mode === 'censor';
    setGroupSelection(filterModeGroup, 'data-mode', mode);
    setGroupSelection(censorCharGroup, 'data-char', state.settings.censorChar);
    preserveFirstRow.hidden = !isCensor;
    censorCharRow.hidden = !isCensor;
  }

  function applyLanguageUI(lang) {
    state.lang = lang;
    setGroupSelection(langGroup, 'data-lang', lang);
    applyI18n(lang);
    renderHeroState();
    renderSiteState();
  }

  function formatNumber(n) {
    const num = Number(n) || 0;
    try {
      const locale = state.lang === 'tr' ? 'tr-TR' : (state.lang === 'de' ? 'de-DE' : 'en-US');
      return num.toLocaleString(locale);
    } catch (e) {
      return String(num);
    }
  }

  // Wire navigation actions (close popup after opening tab so mobile full-screen popups dismiss cleanly)
  const openOptions = async () => {
    await extApi.openOptionsPage();
    window.close();
  };
  openOptionsBtn.addEventListener('click', openOptions);
  openOptionsBigBtn.addEventListener('click', openOptions);
  openManualPopupBtn.addEventListener('click', async () => {
    await extApi.openTab(extApi.getRuntimeUrl('options.html#manual'));
    window.close();
  });

  // Language switcher
  langGroup.addEventListener('click', async (e) => {
    const btn = e.target.closest('.m3-seg-btn');
    if (!btn) return;
    const nextLang = btn.getAttribute('data-lang');
    if (!nextLang || nextLang === state.lang) return;
    await saveLanguage(nextLang);
    applyLanguageUI(nextLang);
    totalCountElem.textContent = formatNumber(state.settings.totalBlockedCount);
  });

  // Master toggle
  masterToggle.addEventListener('change', async () => {
    state.settings.enabled = masterToggle.checked;
    renderHeroState();
    await extApi.storageSet({ enabled: state.settings.enabled });
  });

  // Per-site whitelist toggle (handles both exact host and parent-domain entries cleanly)
  siteWhitelistToggle.addEventListener('change', async () => {
    if (!state.currentHost || state.isDefaultAI) return;
    const shouldDisable = siteWhitelistToggle.checked;
    const stored = await extApi.storageGet(['whitelistedDomains']);
    let list = normalizeSettings(stored).whitelistedDomains.slice();

    if (shouldDisable) {
      if (!findMatchingWhitelistEntry(state.currentHost, list)) {
        list.push(state.currentHost);
      }
    } else {
      const matched = findMatchingWhitelistEntry(state.currentHost, list);
      list = list.filter(d => d !== state.currentHost && d !== matched);
    }

    state.settings.whitelistedDomains = list;
    renderSiteState();
    await extApi.storageSet({ whitelistedDomains: list });
  });

  // Filter mode connected button group
  filterModeGroup.addEventListener('click', async (e) => {
    const btn = e.target.closest('.m3-seg-btn');
    if (!btn) return;
    const mode = btn.getAttribute('data-mode');
    if (!mode || mode === state.settings.filterMode) return;
    state.settings.filterMode = mode;
    renderFilterModeControls();
    await extApi.storageSet({ filterMode: mode });
  });

  // Censor character connected button group
  censorCharGroup.addEventListener('click', async (e) => {
    const btn = e.target.closest('.m3-seg-btn');
    if (!btn) return;
    const ch = btn.getAttribute('data-char');
    if (!ch || ch === state.settings.censorChar) return;
    state.settings.censorChar = ch;
    setGroupSelection(censorCharGroup, 'data-char', ch);
    await extApi.storageSet({ censorChar: ch });
  });

  // Preserve first letter switch
  preserveFirstToggle.addEventListener('change', async () => {
    state.settings.preserveFirst = preserveFirstToggle.checked;
    await extApi.storageSet({ preserveFirst: state.settings.preserveFirst });
  });

  // Mute audio switch
  muteAudioToggle.addEventListener('change', async () => {
    state.settings.muteAudio = muteAudioToggle.checked;
    await extApi.storageSet({ muteAudio: state.settings.muteAudio });
  });

  // Reload / Rescan current tab
  reloadBtn.addEventListener('click', async () => {
    if (state.activeTabId !== null) {
      await extApi.reloadTab(state.activeTabId);
      window.close();
    }
  });

  // Hydrate initial state in parallel (zero callback races!)
  const [rawSettings, activeTab] = await Promise.all([
    extApi.storageGet([
      'language', 'enabled', 'filterMode', 'preserveFirst',
      'censorChar', 'muteAudio', 'totalBlockedCount', 'whitelistedDomains'
    ]),
    extApi.queryActiveTab()
  ]);

  state.settings = normalizeSettings(rawSettings);
  state.lang = state.settings.language || detectDefaultLanguage();

  if (activeTab && activeTab.url && activeTab.url.startsWith('http')) {
    try {
      state.currentHost = new URL(activeTab.url).hostname.toLowerCase();
      state.activeTabId = activeTab.id;
      state.isDefaultAI = isDefaultExcluded(state.currentHost);
    } catch (e) {
      state.isInternalPage = true;
    }
  } else {
    state.isInternalPage = true;
  }

  masterToggle.checked = state.settings.enabled;
  muteAudioToggle.checked = state.settings.muteAudio;
  preserveFirstToggle.checked = state.settings.preserveFirst;
  totalCountElem.textContent = formatNumber(state.settings.totalBlockedCount);

  renderFilterModeControls();
  applyLanguageUI(state.lang);

  // Query live page stats & background Turbo status cleanly without racing language/storage
  if (state.activeTabId !== null) {
    const [pageStats, bgTurbo] = await Promise.all([
      extApi.sendTabMessage(state.activeTabId, { action: 'getPageStats' }),
      extApi.sendRuntimeMessage({ action: 'getTabTurboStatus', tabId: state.activeTabId })
    ]);

    if (pageStats && typeof pageStats.count === 'number') {
      pageCountElem.textContent = formatNumber(pageStats.count);
    }
    state.isTurboActive = Boolean(
      (pageStats && pageStats.turboActive) || (bgTurbo && bgTurbo.turboActive)
    );
    renderHeroState();
  }
});

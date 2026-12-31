// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb - Options Controller
 * Promise-first via CleanWebShared.extApi, safe DOM creation (CSP clean).
 */

document.addEventListener('DOMContentLoaded', async () => {
  const {
    DEFAULT_EXCLUDED_DOMAINS,
    DEFAULT_SETTINGS,
    MAX_CUSTOM_WORDS,
    parseUnmuteDelay,
    parseExpBufferMs,
    normalizeDomain,
    normalizeWordEntry,
    normalizeSettings,
    detectDefaultLanguage,
    extApi
  } = CleanWebShared;
  const TimedText = (typeof CleanWebTimedText !== 'undefined') ? CleanWebTimedText : null;

  const langGroup = document.getElementById('langGroup');
  const optFilterModeGroup = document.getElementById('optFilterModeGroup');
  const optPreserveFirst = document.getElementById('optPreserveFirst');
  const optPreserveFirstContainer = document.getElementById('optPreserveFirstContainer');
  const optCensorCharGroup = document.getElementById('optCensorCharGroup');
  const optCensorCharContainer = document.getElementById('optCensorCharContainer');
  const modePreviewText = document.getElementById('modePreviewText');
  const optFilterLangGroup = document.getElementById('optFilterLangGroup');
  const optFilterPageText = document.getElementById('optFilterPageText');

  const optMuteAudio = document.getElementById('optMuteAudio');
  const optUnmuteDelay = document.getElementById('optUnmuteDelay');
  const delaySliderControl = document.getElementById('delaySliderControl');
  const delaySettingItem = document.getElementById('delaySettingItem');
  const delayVal = document.getElementById('delayVal');

  const optExpWordTiming = document.getElementById('optExpWordTiming');
  const expToggleItem = document.getElementById('expToggleItem');
  const expBeforeItem = document.getElementById('expBeforeItem');
  const expAfterItem = document.getElementById('expAfterItem');
  const optExpBeforeMs = document.getElementById('optExpBeforeMs');
  const optExpAfterMs = document.getElementById('optExpAfterMs');
  const expBeforeSliderControl = document.getElementById('expBeforeSliderControl');
  const expAfterSliderControl = document.getElementById('expAfterSliderControl');
  const expBeforeVal = document.getElementById('expBeforeVal');
  const expAfterVal = document.getElementById('expAfterVal');
  const expTimelineStat = document.getElementById('expTimelineStat');
  const expTimelineMute = document.getElementById('expTimelineMute');
  const expTimelineWord = document.getElementById('expTimelineWord');

  const customBlockedFieldWrap = document.getElementById('customBlockedFieldWrap');
  const customBlockedInput = document.getElementById('customBlockedInput');
  const addCustomBlockedBtn = document.getElementById('addCustomBlockedBtn');
  const customBlockedError = document.getElementById('customBlockedError');
  const customBlockedPills = document.getElementById('customBlockedPills');

  const customAllowedFieldWrap = document.getElementById('customAllowedFieldWrap');
  const customAllowedInput = document.getElementById('customAllowedInput');
  const addCustomAllowedBtn = document.getElementById('addCustomAllowedBtn');
  const customAllowedError = document.getElementById('customAllowedError');
  const customAllowedPills = document.getElementById('customAllowedPills');

  const aiPills = document.getElementById('aiPills');
  const whitelistFieldWrap = document.getElementById('whitelistFieldWrap');
  const whitelistInput = document.getElementById('whitelistInput');
  const addWhitelistBtn = document.getElementById('addWhitelistBtn');
  const whitelistError = document.getElementById('whitelistError');
  const whitelistPills = document.getElementById('whitelistPills');

  const exportSettingsBtn = document.getElementById('exportSettingsBtn');
  const importSettingsBtn = document.getElementById('importSettingsBtn');
  const importFileInput = document.getElementById('importFileInput');
  const resetSettingsBtn = document.getElementById('resetSettingsBtn');
  const resetSettingsLabel = document.getElementById('resetSettingsLabel');

  const saveTopBtn = document.getElementById('saveTopBtn');
  const saveToast = document.getElementById('saveToast');
  const saveToastText = document.getElementById('saveToastText');

  const openManualBtn = document.getElementById('openManualBtn');
  const userManualModal = document.getElementById('userManualModal');
  const closeManualBtn = document.getElementById('closeManualBtn');
  const closeManualBottomBtn = document.getElementById('closeManualBottomBtn');

  let currentLang = detectDefaultLanguage();
  let state = normalizeSettings({});
  let autoSaveTimer = null;
  let snackbarTimer = null;
  let resetConfirmTimer = null;
  let resetArmed = false;
  let lastFocusedBeforeModal = null;

  function setGroupSelection(groupEl, attr, value) {
    if (!groupEl) return;
    groupEl.querySelectorAll('.m3-seg-btn').forEach((btn) => {
      const selected = btn.getAttribute(attr) === value;
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      btn.classList.toggle('selected', selected);
    });
  }

  function renderFilterLanguageChips() {
    if (!optFilterLangGroup) return;
    optFilterLangGroup.querySelectorAll('.m3-chip-filter').forEach((btn) => {
      const code = btn.getAttribute('data-filter-lang');
      const active = Boolean(state.filterLanguages && state.filterLanguages[code] !== false);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  const DEMO_CUE_START = 30000;
  const DEMO_CUE_END = 38000;
  const DEMO_CUE_TEXT = 'abcdef ghedjdfdf sadljsfdfetmgs   kasmdaskdnmasdkasd cussword kajsdaskndadk kjasdkjaskjd.';
  const DEMO_WORD_MATCH = [{
    word: 'cussword',
    startIndex: DEMO_CUE_TEXT.indexOf('cussword'),
    endIndex: DEMO_CUE_TEXT.indexOf('cussword') + 'cussword'.length
  }];

  function formatDemoClock(ms) {
    const clamped = Math.max(0, ms);
    const totalSec = clamped / 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = (totalSec % 60).toFixed(2).padStart(5, '0');
    return `${String(mins).padStart(2, '0')}:${secs}`;
  }

  function updateExperimentalTimeline() {
    if (!expTimelineMute || !expTimelineWord || !expTimelineStat) return;
    const span = (TimedText && typeof TimedText.estimateWordSpansInCue === 'function')
      ? (TimedText.estimateWordSpansInCue(DEMO_CUE_TEXT, DEMO_CUE_START, DEMO_CUE_END, DEMO_WORD_MATCH, currentLang)[0] || [34630, 35480])
      : [34630, 35480];
    const muteStart = Math.max(DEMO_CUE_START, span[0] - state.expBeforeMs);
    const muteEnd = Math.min(DEMO_CUE_END, span[1] + state.expAfterMs);
    const dur = DEMO_CUE_END - DEMO_CUE_START;

    const wordLeftPct = ((span[0] - DEMO_CUE_START) / dur) * 100;
    const wordWidthPct = Math.max(2, ((span[1] - span[0]) / dur) * 100);
    const muteLeftPct = ((muteStart - DEMO_CUE_START) / dur) * 100;
    const muteWidthPct = Math.max(2, ((muteEnd - muteStart) / dur) * 100);

    expTimelineWord.style.left = `${wordLeftPct.toFixed(1)}%`;
    expTimelineWord.style.width = `${wordWidthPct.toFixed(1)}%`;
    expTimelineMute.style.left = `${muteLeftPct.toFixed(1)}%`;
    expTimelineMute.style.width = `${muteWidthPct.toFixed(1)}%`;

    const mutedSec = ((muteEnd - muteStart) / 1000).toFixed(2);
    expTimelineStat.textContent = t('sec2_exp_timeline_stat', currentLang)
      .replace('{start}', formatDemoClock(muteStart))
      .replace('{end}', formatDemoClock(muteEnd))
      .replace('{dur}', mutedSec);
  }

  function updateSliderVisual() {
    const val = parseUnmuteDelay(optUnmuteDelay.value);
    const pct = (val / 400) * 100;
    delaySliderControl.style.setProperty('--slider-pct', `${pct}%`);
    delayVal.textContent = `${val} ms`;
    delaySettingItem.classList.toggle('delay-muted', !state.muteAudio || state.experimentalWordTiming);

    const bVal = parseExpBufferMs(optExpBeforeMs.value);
    const aVal = parseExpBufferMs(optExpAfterMs.value);
    expBeforeSliderControl.style.setProperty('--slider-pct', `${(bVal / 1000) * 100}%`);
    expAfterSliderControl.style.setProperty('--slider-pct', `${(aVal / 1000) * 100}%`);
    expBeforeVal.textContent = `${bVal} ms`;
    expAfterVal.textContent = `${aVal} ms`;

    const showExp = Boolean(state.experimentalWordTiming);
    expBeforeItem.hidden = !showExp;
    expAfterItem.hidden = !showExp;
    expToggleItem.classList.toggle('delay-muted', !state.muteAudio);
    expBeforeItem.classList.toggle('delay-muted', !state.muteAudio);
    expAfterItem.classList.toggle('delay-muted', !state.muteAudio);
    if (showExp) updateExperimentalTimeline();
  }

  function updateModePreview() {
    if (state.filterMode === 'remove') {
      modePreviewText.textContent = t('sec1_preview_sample_remove', currentLang);
      return;
    }
    if (state.filterMode === 'substitute') {
      modePreviewText.textContent = t('sec1_preview_sample_substitute', currentLang);
      return;
    }
    const ch = state.censorChar || '*';
    const initial = currentLang === 'tr' ? 'k' : 'w';
    const mask = state.preserveFirst ? (initial + ch.repeat(3)) : ch.repeat(4);
    modePreviewText.textContent = t('sec1_preview_sample_censor', currentLang).replace('{mask}', mask);
  }

  function updateModeUI() {
    const isCensor = state.filterMode === 'censor';
    setGroupSelection(optFilterModeGroup, 'data-mode', state.filterMode);
    setGroupSelection(optCensorCharGroup, 'data-char', state.censorChar);
    optPreserveFirstContainer.hidden = !isCensor;
    optCensorCharContainer.hidden = !isCensor;
    updateModePreview();
  }

  function clearFieldError(errorEl, wrapEl) {
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = '';
    }
    if (wrapEl) wrapEl.classList.remove('has-error');
  }

  function showFieldError(errorEl, wrapEl, msg) {
    if (errorEl) {
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }
    if (wrapEl) wrapEl.classList.add('has-error');
  }

  function renderAiPlatforms() {
    aiPills.replaceChildren();
    DEFAULT_EXCLUDED_DOMAINS.forEach((domain) => {
      const chip = document.createElement('span');
      chip.className = 'm3-chip';
      chip.textContent = domain;
      aiPills.appendChild(chip);
    });
  }

  function createRemoveIconSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z');
    svg.appendChild(path);
    return svg;
  }

  function renderRemovableChips(container, items, emptyKey, removeAriaKey, onRemove) {
    if (!container) return;
    container.replaceChildren();
    if (!items || items.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'empty-chip';
      empty.textContent = t(emptyKey, currentLang);
      container.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const chip = document.createElement('span');
      chip.className = 'm3-chip m3-chip-input';
      chip.appendChild(document.createTextNode(item));

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'm3-chip-remove';
      removeBtn.setAttribute('aria-label', `${t(removeAriaKey, currentLang)} ${item}`);
      removeBtn.appendChild(createRemoveIconSvg());
      removeBtn.addEventListener('click', () => onRemove(item));

      chip.appendChild(removeBtn);
      container.appendChild(chip);
    });
  }

  function renderAllChipLists() {
    renderRemovableChips(
      customBlockedPills,
      state.customBlockedWords,
      'sec3_custom_block_empty',
      'sec3_remove_word',
      (word) => {
        state.customBlockedWords = state.customBlockedWords.filter(w => w !== word);
        renderAllChipLists();
        scheduleAutoSave();
      }
    );
    renderRemovableChips(
      customAllowedPills,
      state.customAllowedWords,
      'sec3_custom_allow_empty',
      'sec3_remove_word',
      (word) => {
        state.customAllowedWords = state.customAllowedWords.filter(w => w !== word);
        renderAllChipLists();
        scheduleAutoSave();
      }
    );
    renderRemovableChips(
      whitelistPills,
      state.whitelistedDomains,
      'sec3_whitelist_empty',
      'sec3_remove_domain',
      (domain) => {
        state.whitelistedDomains = state.whitelistedDomains.filter(item => item !== domain);
        renderAllChipLists();
        scheduleAutoSave();
      }
    );
  }

  function showSnackbar(message) {
    saveToastText.textContent = message;
    saveToast.classList.add('visible');
    clearTimeout(snackbarTimer);
    snackbarTimer = setTimeout(() => {
      saveToast.classList.remove('visible');
    }, 2400);
  }

  function buildPersistablePayload() {
    return {
      language: currentLang,
      filterMode: state.filterMode,
      preserveFirst: state.preserveFirst,
      censorChar: state.censorChar,
      filterPageText: state.filterPageText,
      filterLanguages: {
        tr: Boolean(state.filterLanguages.tr),
        en: Boolean(state.filterLanguages.en),
        de: Boolean(state.filterLanguages.de)
      },
      customBlockedWords: state.customBlockedWords.slice(),
      customAllowedWords: state.customAllowedWords.slice(),
      muteAudio: state.muteAudio,
      unmuteDelay: state.unmuteDelay,
      experimentalWordTiming: state.experimentalWordTiming,
      expBeforeMs: state.expBeforeMs,
      expAfterMs: state.expAfterMs,
      whitelistedDomains: state.whitelistedDomains.slice()
    };
  }

  async function saveAll(showFeedback = false) {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    await extApi.storageSet(buildPersistablePayload());
    if (showFeedback) {
      showSnackbar(t('toast_saved', currentLang));
    }
  }

  function scheduleAutoSave() {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      autoSaveTimer = null;
      saveAll(false);
    }, 120);
  }

  function disarmResetButton() {
    resetArmed = false;
    clearTimeout(resetConfirmTimer);
    if (resetSettingsBtn) resetSettingsBtn.classList.remove('confirm-armed');
    if (resetSettingsLabel) resetSettingsLabel.textContent = t('sec4_btn_reset', currentLang);
  }

  function syncControlsFromState() {
    optPreserveFirst.checked = state.preserveFirst;
    optFilterPageText.checked = state.filterPageText;
    optMuteAudio.checked = state.muteAudio;
    optUnmuteDelay.value = String(state.unmuteDelay);
    optExpWordTiming.checked = state.experimentalWordTiming;
    optExpBeforeMs.value = String(state.expBeforeMs);
    optExpAfterMs.value = String(state.expAfterMs);

    renderFilterLanguageChips();
    updateSliderVisual();
    updateModeUI();
    renderAllChipLists();
  }

  function applyLanguageUI(lang) {
    currentLang = lang;
    setGroupSelection(langGroup, 'data-lang', lang);
    applyI18n(lang);
    updateModePreview();
    if (state.experimentalWordTiming) updateExperimentalTimeline();
    renderAllChipLists();
    if (resetArmed && resetSettingsLabel) {
      resetSettingsLabel.textContent = t('sec4_btn_reset_confirm', currentLang);
    }
  }

  function handleAddCustomWord(listKey, inputEl, errorEl, wrapEl) {
    clearFieldError(errorEl, wrapEl);
    const raw = inputEl.value.trim();
    if (!raw) return;

    const normalized = normalizeWordEntry(raw);
    if (!normalized) {
      showFieldError(errorEl, wrapEl, t('sec3_invalid_word', currentLang));
      return;
    }

    const list = state[listKey];
    const normKey = normalized.includes(' = ') ? normalized.split(' = ')[0] : normalized;
    if (list.some(item => (item.includes(' = ') ? item.split(' = ')[0] : item) === normKey)) {
      showFieldError(errorEl, wrapEl, t('sec3_duplicate_word', currentLang));
      return;
    }
    if (list.length >= MAX_CUSTOM_WORDS) {
      showFieldError(errorEl, wrapEl, t('sec3_word_limit', currentLang));
      return;
    }

    list.push(normalized);
    inputEl.value = '';
    renderAllChipLists();
    scheduleAutoSave();
  }

  function handleAddWhitelist() {
    clearFieldError(whitelistError, whitelistFieldWrap);
    const raw = whitelistInput.value.trim();
    if (!raw) return;

    const normalized = normalizeDomain(raw);
    if (!normalized) {
      showFieldError(whitelistError, whitelistFieldWrap, t('sec3_invalid_domain', currentLang));
      return;
    }

    if (state.whitelistedDomains.includes(normalized)) {
      showFieldError(whitelistError, whitelistFieldWrap, t('sec3_duplicate_domain', currentLang));
      return;
    }

    state.whitelistedDomains.push(normalized);
    whitelistInput.value = '';
    renderAllChipLists();
    scheduleAutoSave();
  }

  // Event bindings
  langGroup.addEventListener('click', async (e) => {
    const btn = e.target.closest('.m3-seg-btn');
    if (!btn) return;
    const nextLang = btn.getAttribute('data-lang');
    if (!nextLang || nextLang === currentLang) return;
    await saveLanguage(nextLang);
    applyLanguageUI(nextLang);
  });

  optFilterModeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.m3-seg-btn');
    if (!btn) return;
    const mode = btn.getAttribute('data-mode');
    if (!mode || mode === state.filterMode) return;
    state.filterMode = mode;
    updateModeUI();
    scheduleAutoSave();
  });

  optPreserveFirst.addEventListener('change', () => {
    state.preserveFirst = optPreserveFirst.checked;
    updateModePreview();
    scheduleAutoSave();
  });

  optCensorCharGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.m3-seg-btn');
    if (!btn) return;
    const ch = btn.getAttribute('data-char');
    if (!ch || ch === state.censorChar) return;
    state.censorChar = ch;
    setGroupSelection(optCensorCharGroup, 'data-char', ch);
    updateModePreview();
    scheduleAutoSave();
  });

  optFilterLangGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.m3-chip-filter');
    if (!btn) return;
    const code = btn.getAttribute('data-filter-lang');
    if (!code || !(code in state.filterLanguages)) return;
    state.filterLanguages = {
      ...state.filterLanguages,
      [code]: !state.filterLanguages[code]
    };
    renderFilterLanguageChips();
    scheduleAutoSave();
  });

  optFilterPageText.addEventListener('change', () => {
    state.filterPageText = optFilterPageText.checked;
    scheduleAutoSave();
  });

  optMuteAudio.addEventListener('change', () => {
    state.muteAudio = optMuteAudio.checked;
    updateSliderVisual();
    scheduleAutoSave();
  });

  optUnmuteDelay.addEventListener('input', () => {
    state.unmuteDelay = parseUnmuteDelay(optUnmuteDelay.value);
    updateSliderVisual();
    scheduleAutoSave();
  });

  optExpWordTiming.addEventListener('change', () => {
    state.experimentalWordTiming = optExpWordTiming.checked;
    updateSliderVisual();
    scheduleAutoSave();
  });

  optExpBeforeMs.addEventListener('input', () => {
    state.expBeforeMs = parseExpBufferMs(optExpBeforeMs.value);
    updateSliderVisual();
    scheduleAutoSave();
  });

  optExpAfterMs.addEventListener('input', () => {
    state.expAfterMs = parseExpBufferMs(optExpAfterMs.value);
    updateSliderVisual();
    scheduleAutoSave();
  });

  addCustomBlockedBtn.addEventListener('click', () => {
    handleAddCustomWord('customBlockedWords', customBlockedInput, customBlockedError, customBlockedFieldWrap);
  });
  customBlockedInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddCustomWord('customBlockedWords', customBlockedInput, customBlockedError, customBlockedFieldWrap);
    }
  });
  customBlockedInput.addEventListener('input', () => {
    if (!customBlockedError.hidden) clearFieldError(customBlockedError, customBlockedFieldWrap);
  });

  addCustomAllowedBtn.addEventListener('click', () => {
    handleAddCustomWord('customAllowedWords', customAllowedInput, customAllowedError, customAllowedFieldWrap);
  });
  customAllowedInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddCustomWord('customAllowedWords', customAllowedInput, customAllowedError, customAllowedFieldWrap);
    }
  });
  customAllowedInput.addEventListener('input', () => {
    if (!customAllowedError.hidden) clearFieldError(customAllowedError, customAllowedFieldWrap);
  });

  addWhitelistBtn.addEventListener('click', handleAddWhitelist);
  whitelistInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddWhitelist();
    }
  });
  whitelistInput.addEventListener('input', () => {
    if (!whitelistError.hidden) clearFieldError(whitelistError, whitelistFieldWrap);
  });

  // Export JSON backup
  exportSettingsBtn.addEventListener('click', () => {
    const exportObj = {
      schema: 'cleanweb-settings-v1',
      exportedAt: new Date().toISOString(),
      settings: buildPersistablePayload()
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cleanweb-settings.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showSnackbar(t('toast_exported', currentLang));
  });

  // Import JSON backup
  importSettingsBtn.addEventListener('click', () => {
    importFileInput.value = '';
    importFileInput.click();
  });

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files && importFileInput.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rawObj = (parsed && typeof parsed === 'object' && parsed.settings && typeof parsed.settings === 'object')
        ? parsed.settings
        : parsed;
      if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
        throw new Error('Invalid structure');
      }
      const normalized = normalizeSettings(rawObj);
      state = normalized;
      if (normalized.language) currentLang = normalized.language;
      syncControlsFromState();
      applyLanguageUI(currentLang);
      await saveAll(false);
      showSnackbar(t('toast_imported', currentLang));
    } catch (err) {
      showSnackbar(t('toast_import_error', currentLang));
    }
  });

  // Reset to defaults (2-tap inline confirmation — no blocking browser confirm dialog)
  resetSettingsBtn.addEventListener('click', async () => {
    if (!resetArmed) {
      resetArmed = true;
      resetSettingsBtn.classList.add('confirm-armed');
      resetSettingsLabel.textContent = t('sec4_btn_reset_confirm', currentLang);
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = setTimeout(disarmResetButton, 4000);
      return;
    }
    disarmResetButton();
    const keepLang = currentLang;
    state = normalizeSettings(DEFAULT_SETTINGS);
    state.language = keepLang;
    syncControlsFromState();
    applyLanguageUI(keepLang);
    await saveAll(false);
    showSnackbar(t('toast_reset', currentLang));
  });

  saveTopBtn.addEventListener('click', () => saveAll(true));

  // User Guide Dialog (with Tab/Shift+Tab focus trap, Escape key, scrim dismissal, and focus restoration)
  function getModalFocusableElements() {
    const selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(userManualModal.querySelectorAll(selector)).filter((el) => !el.hidden && el.offsetParent !== null);
  }

  function openManual() {
    const active = document.activeElement;
    lastFocusedBeforeModal = (active && active !== document.body) ? active : openManualBtn;
    userManualModal.hidden = false;
    closeManualBtn.focus();
  }

  function closeManual() {
    userManualModal.hidden = true;
    const target = (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function' && lastFocusedBeforeModal.isConnected)
      ? lastFocusedBeforeModal
      : openManualBtn;
    lastFocusedBeforeModal = null;
    if (target && typeof target.focus === 'function') {
      target.focus();
    }
  }

  openManualBtn.addEventListener('click', openManual);
  closeManualBtn.addEventListener('click', closeManual);
  closeManualBottomBtn.addEventListener('click', closeManual);
  userManualModal.addEventListener('click', (e) => {
    if (e.target === userManualModal) closeManual();
  });
  document.addEventListener('keydown', (e) => {
    if (userManualModal.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeManual();
      return;
    }
    if (e.key === 'Tab') {
      const focusable = getModalFocusableElements();
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !userManualModal.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !userManualModal.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  // Hydrate initial state
  renderAiPlatforms();
  const raw = await extApi.storageGet([
    'language', 'filterMode', 'preserveFirst', 'censorChar',
    'filterPageText', 'filterLanguages', 'customBlockedWords', 'customAllowedWords',
    'muteAudio', 'unmuteDelay', 'experimentalWordTiming', 'expBeforeMs', 'expAfterMs',
    'whitelistedDomains'
  ]);
  state = normalizeSettings(raw);
  currentLang = state.language || detectDefaultLanguage();

  syncControlsFromState();
  applyLanguageUI(currentLang);

  if (window.location.hash === '#manual') {
    openManual();
  }
});

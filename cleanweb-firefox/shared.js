// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb - Shared Configuration, Domain Utilities & Promise-First WebExtension Adapter
 *
 * Works identically across:
 * - Gecko Desktop & Android (native Promise-based `browser.*` API, NEVER passes callbacks)
 * - Chromium MV3 (callback-wrapped `chrome.*` API)
 * - Standalone UI preview / Node.js tests (graceful no-op fallbacks)
 */

(function (root) {
  'use strict';

  const DEFAULT_EXCLUDED_DOMAINS = Object.freeze([
    'gemini.google.com',
    'chatgpt.com',
    'chat.openai.com',
    'claude.ai',
    'openrouter.ai'
  ]);

  const VALID_FILTER_MODES = Object.freeze(['remove', 'censor', 'substitute']);
  const VALID_CENSOR_CHARS = Object.freeze(['*', '#', '\u2022']);
  const VALID_LANGUAGES = Object.freeze(['tr', 'en', 'de']);
  const DEFAULT_FILTER_LANGUAGES = Object.freeze({ tr: true, en: true, de: true });
  const MAX_CUSTOM_WORDS = 200;

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    filterMode: 'substitute',
    preserveFirst: false,
    censorChar: '*',
    filterPageText: true,
    filterLanguages: DEFAULT_FILTER_LANGUAGES,
    customBlockedWords: [],
    customAllowedWords: [],
    muteAudio: true,
    unmuteDelay: 150,
    experimentalWordTiming: false,
    expBeforeMs: 250,
    expAfterMs: 250,
    whitelistedDomains: [],
    totalBlockedCount: 0,
    language: ''
  });

  function parseUnmuteDelay(value, fallback = DEFAULT_SETTINGS.unmuteDelay) {
    if (value === undefined || value === null || value === '') return fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(400, Math.round(n)));
  }

  function parseExpBufferMs(value, fallback = DEFAULT_SETTINGS.expBeforeMs) {
    if (value === undefined || value === null || value === '') return fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(1000, Math.round(n)));
  }

  /**
   * Normalizes user-entered domain or URL into a clean lowercase hostname.
   * Returns '' if the input is not a valid domain/hostname.
   */
  function normalizeDomain(input) {
    if (typeof input !== 'string') return '';
    let val = input.trim().toLowerCase();
    if (!val) return '';

    // Strip protocol if provided or parse as URL
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(val)) {
      try {
        val = new URL(val).hostname.toLowerCase();
      } catch (e) {
        return '';
      }
    } else {
      // Strip leading wildcard / dot, path, query, fragment, port
      val = val.replace(/^\*\./, '').replace(/^\.+/, '');
      val = val.split(/[/?#]/)[0];
      val = val.replace(/:\d+$/, '');
    }

    val = val.replace(/\.+$/, '');
    if (!val || val.length > 253) return '';
    if (val === 'localhost') return val;
    if (!val.includes('.')) return '';

    // Validate DNS labels (supports ASCII & punycode / standard domain labels)
    const labels = val.split('.');
    for (let i = 0; i < labels.length; i++) {
      const label = labels[i];
      if (!label || label.length > 63) return '';
      if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) return '';
    }
    return val;
  }

  function normalizeWhitelist(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const d = normalizeDomain(list[i]);
      if (d && !seen.has(d)) {
        seen.add(d);
        out.push(d);
      }
    }
    return out;
  }

  function isHostMatchingList(host, list) {
    if (!host || !Array.isArray(list) || list.length === 0) return false;
    const h = String(host).toLowerCase().replace(/\.+$/, '');
    for (let i = 0; i < list.length; i++) {
      const d = String(list[i]).toLowerCase().replace(/\.+$/, '');
      if (d && (h === d || h.endsWith('.' + d))) return true;
    }
    return false;
  }

  function findMatchingWhitelistEntry(host, list) {
    if (!host || !Array.isArray(list) || list.length === 0) return null;
    const h = String(host).toLowerCase().replace(/\.+$/, '');
    for (let i = 0; i < list.length; i++) {
      const d = String(list[i]).toLowerCase().replace(/\.+$/, '');
      if (d && (h === d || h.endsWith('.' + d))) return d;
    }
    return null;
  }

  function isDefaultExcluded(host) {
    return isHostMatchingList(host, DEFAULT_EXCLUDED_DOMAINS);
  }

  function isDomainExcluded(host, whitelistedDomains) {
    if (!host) return false;
    return isDefaultExcluded(host) || isHostMatchingList(host, whitelistedDomains);
  }

  function normalizeWordEntry(input) {
    if (typeof input !== 'string') return '';
    const raw = input
      .replace(/[\u200B-\u200D\u00AD\u2060\uFEFF]/g, '')
      .normalize('NFC')
      .trim();
    if (!raw) return '';

    const eqIdx = raw.indexOf('=');
    if (eqIdx > 0) {
      const left = raw.slice(0, eqIdx).replace(/\u0130/g, 'i').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
      const right = raw.slice(eqIdx + 1).trim().replace(/\s+/g, ' ');
      if (left.length < 2 || left.length > 48 || !/[\p{L}\p{N}]/u.test(left)) return '';
      if (right.length < 1 || right.length > 48) return '';
      return `${left} = ${right}`;
    }

    const cleaned = raw.replace(/\u0130/g, 'i').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').toLowerCase();
    if (cleaned.length < 2 || cleaned.length > 48) return '';
    if (!/[\p{L}\p{N}]/u.test(cleaned)) return '';
    return cleaned;
  }

  function normalizeWordList(list, max = MAX_CUSTOM_WORDS) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const w = normalizeWordEntry(list[i]);
      if (!w) continue;
      const dedupeKey = w.includes(' = ') ? w.split(' = ')[0] : w;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        out.push(w);
        if (out.length >= max) break;
      }
    }
    return out;
  }

  function normalizeFilterLanguages(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    return {
      tr: src.tr !== undefined ? Boolean(src.tr) : true,
      en: src.en !== undefined ? Boolean(src.en) : true,
      de: src.de !== undefined ? Boolean(src.de) : true
    };
  }

  function detectDefaultLanguage() {
    try {
      const navLang = (typeof navigator !== 'undefined' && navigator.language) ? navigator.language.toLowerCase() : '';
      if (navLang.startsWith('tr')) return 'tr';
      if (navLang.startsWith('de')) return 'de';
      return 'en';
    } catch (e) {
      return 'en';
    }
  }

  function normalizeSettings(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    return {
      enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_SETTINGS.enabled,
      filterMode: VALID_FILTER_MODES.includes(src.filterMode) ? src.filterMode : DEFAULT_SETTINGS.filterMode,
      preserveFirst: src.preserveFirst !== undefined ? Boolean(src.preserveFirst) : DEFAULT_SETTINGS.preserveFirst,
      censorChar: VALID_CENSOR_CHARS.includes(src.censorChar) ? src.censorChar : DEFAULT_SETTINGS.censorChar,
      filterPageText: src.filterPageText !== undefined ? Boolean(src.filterPageText) : DEFAULT_SETTINGS.filterPageText,
      filterLanguages: normalizeFilterLanguages(src.filterLanguages),
      customBlockedWords: normalizeWordList(src.customBlockedWords),
      customAllowedWords: normalizeWordList(src.customAllowedWords),
      muteAudio: src.muteAudio !== undefined ? Boolean(src.muteAudio) : DEFAULT_SETTINGS.muteAudio,
      unmuteDelay: parseUnmuteDelay(src.unmuteDelay, DEFAULT_SETTINGS.unmuteDelay),
      experimentalWordTiming: src.experimentalWordTiming !== undefined ? Boolean(src.experimentalWordTiming) : DEFAULT_SETTINGS.experimentalWordTiming,
      expBeforeMs: parseExpBufferMs(src.expBeforeMs, DEFAULT_SETTINGS.expBeforeMs),
      expAfterMs: parseExpBufferMs(src.expAfterMs, DEFAULT_SETTINGS.expAfterMs),
      whitelistedDomains: normalizeWhitelist(src.whitelistedDomains),
      totalBlockedCount: (typeof src.totalBlockedCount === 'number' && Number.isFinite(src.totalBlockedCount) && src.totalBlockedCount >= 0)
        ? Math.floor(src.totalBlockedCount)
        : 0,
      language: VALID_LANGUAGES.includes(src.language) ? src.language : ''
    };
  }

  /**
   * Merges overlapping or near-adjacent [startMs, endMs] intervals to avoid audio chatter.
   */
  function mergeIntervals(intervals, gapMs = 180) {
    if (!Array.isArray(intervals) || intervals.length === 0) return [];
    const sorted = intervals
      .filter(iv => Array.isArray(iv) && iv.length >= 2 && Number.isFinite(iv[0]) && Number.isFinite(iv[1]) && iv[1] > iv[0])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (sorted.length === 0) return [];

    const merged = [[Math.max(0, Math.round(sorted[0][0])), Math.round(sorted[0][1])]];
    for (let i = 1; i < sorted.length; i++) {
      const prev = merged[merged.length - 1];
      const curStart = Math.max(0, Math.round(sorted[i][0]));
      const curEnd = Math.round(sorted[i][1]);
      if (curStart <= prev[1] + gapMs) {
        if (curEnd > prev[1]) prev[1] = curEnd;
      } else {
        merged.push([curStart, curEnd]);
      }
    }
    return merged;
  }

  /**
   * Creates a Promise-first WebExtension adapter around either native Gecko `browser.*`
   * (Promise-only — NEVER passes a callback argument!) or Chromium `chrome.*`.
   */
  function createExtApi(customGlobal) {
    const g = customGlobal || root;
    const hasNativeBrowser = Boolean(g && typeof g.browser !== 'undefined' && g.browser && g.browser.runtime);
    const hasChrome = Boolean(g && typeof g.chrome !== 'undefined' && g.chrome && g.chrome.runtime);
    const raw = hasNativeBrowser ? g.browser : (hasChrome ? g.chrome : null);

    function callApi(obj, method, args) {
      if (!obj || typeof obj[method] !== 'function') {
        return Promise.resolve(undefined);
      }
      if (hasNativeBrowser) {
        try {
          return Promise.resolve(obj[method](...args));
        } catch (err) {
          return Promise.reject(err);
        }
      }
      return new Promise((resolve, reject) => {
        try {
          let settled = false;
          const ret = obj[method](...args, (result) => {
            if (settled) return;
            settled = true;
            const lastErr = raw && raw.runtime && raw.runtime.lastError;
            if (lastErr) reject(new Error(lastErr.message || String(lastErr)));
            else resolve(result);
          });
          if (ret && typeof ret.then === 'function') {
            ret.then(
              (val) => { if (!settled) { settled = true; resolve(val); } },
              (err) => { if (!settled) { settled = true; reject(err); } }
            );
          }
        } catch (err) {
          reject(err);
        }
      });
    }

    return {
      raw,
      usesNativeBrowser: hasNativeBrowser,
      isAvailable: Boolean(raw),

      getManifestVersion() {
        try {
          if (raw && raw.runtime && typeof raw.runtime.getManifest === 'function') {
            const m = raw.runtime.getManifest();
            return (m && typeof m.version === 'string') ? m.version : '';
          }
        } catch (e) {}
        return '';
      },

      storageGet(keys) {
        if (!raw || !raw.storage || !raw.storage.local) return Promise.resolve({});
        return callApi(raw.storage.local, 'get', [keys]).then(res => res || {}).catch(() => ({}));
      },

      storageSet(items) {
        if (!raw || !raw.storage || !raw.storage.local) return Promise.resolve();
        return callApi(raw.storage.local, 'set', [items]).then(() => undefined).catch(() => undefined);
      },

      onStorageChanged(listener) {
        if (raw && raw.storage && raw.storage.onChanged) {
          raw.storage.onChanged.addListener(listener);
        }
      },

      queryActiveTab() {
        if (!raw || !raw.tabs) return Promise.resolve(null);
        return callApi(raw.tabs, 'query', [{ active: true, currentWindow: true }])
          .then(tabs => (Array.isArray(tabs) && tabs[0]) ? tabs[0] : null)
          .catch(() => null);
      },

      sendTabMessage(tabId, message) {
        if (!raw || !raw.tabs || tabId === undefined || tabId === null || tabId < 0) {
          return Promise.resolve(null);
        }
        return callApi(raw.tabs, 'sendMessage', [tabId, message]).catch(() => null);
      },

      sendRuntimeMessage(message) {
        if (!raw || !raw.runtime) return Promise.resolve(null);
        return callApi(raw.runtime, 'sendMessage', [message]).catch(() => null);
      },

      updateTabMute(tabId, muted) {
        if (!raw || !raw.tabs || tabId === undefined || tabId === null || tabId < 0) {
          return Promise.resolve(false);
        }
        return callApi(raw.tabs, 'update', [tabId, { muted: Boolean(muted) }])
          .then(() => true)
          .catch(() => false);
      },

      reloadTab(tabId) {
        if (!raw || !raw.tabs || tabId === undefined || tabId === null || tabId < 0) {
          return Promise.resolve();
        }
        return callApi(raw.tabs, 'reload', [tabId]).then(() => undefined).catch(() => undefined);
      },

      openOptionsPage() {
        if (raw && raw.runtime && typeof raw.runtime.openOptionsPage === 'function') {
          return callApi(raw.runtime, 'openOptionsPage', [])
            .then(() => undefined)
            .catch(() => this.openTab(this.getRuntimeUrl('options.html')));
        }
        return this.openTab(this.getRuntimeUrl('options.html'));
      },

      openTab(url) {
        if (!raw || !raw.tabs) {
          if (typeof window !== 'undefined') window.open(url, '_blank');
          return Promise.resolve();
        }
        return callApi(raw.tabs, 'create', [{ url, active: true }])
          .then(() => undefined)
          .catch(() => {
            if (typeof window !== 'undefined') window.open(url, '_blank');
          });
      },

      getRuntimeUrl(path) {
        if (raw && raw.runtime && typeof raw.runtime.getURL === 'function') {
          return raw.runtime.getURL(path);
        }
        return path;
      },

      onRuntimeMessage(handler) {
        if (!raw || !raw.runtime || !raw.runtime.onMessage) return;
        raw.runtime.onMessage.addListener((request, sender, sendResponse) => {
          const out = handler(request, sender);
          if (out === undefined) return false;
          if (hasNativeBrowser) {
            return Promise.resolve(out);
          }
          Promise.resolve(out)
            .then(val => { try { sendResponse(val); } catch (e) {} })
            .catch(() => { try { sendResponse(null); } catch (e) {} });
          return true;
        });
      }
    };
  }

  const extApi = createExtApi(root);

  const api = {
    DEFAULT_EXCLUDED_DOMAINS,
    VALID_FILTER_MODES,
    VALID_CENSOR_CHARS,
    VALID_LANGUAGES,
    DEFAULT_FILTER_LANGUAGES,
    MAX_CUSTOM_WORDS,
    DEFAULT_SETTINGS,
    parseUnmuteDelay,
    parseExpBufferMs,
    normalizeDomain,
    normalizeWhitelist,
    normalizeWordEntry,
    normalizeWordList,
    normalizeFilterLanguages,
    isHostMatchingList,
    findMatchingWhitelistEntry,
    isDefaultExcluded,
    isDomainExcluded,
    detectDefaultLanguage,
    normalizeSettings,
    mergeIntervals,
    createExtApi,
    extApi
  };

  if (root) {
    root.CleanWebShared = api;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

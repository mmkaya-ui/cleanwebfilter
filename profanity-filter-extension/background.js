// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb v2.1 (Chromium MV3 Edition) - Background Service Worker
 * Serializes totalBlockedCount persistence, tracks per-tab YouTube Turbo status,
 * handles tab mute fallback, and routes options requests.
 */

if (typeof importScripts === 'function') {
  importScripts('shared.js');
}

(function () {
  'use strict';

  const Shared = (typeof CleanWebShared !== 'undefined')
    ? CleanWebShared
    : (typeof require === 'function' ? require('./shared.js') : null);

  if (!Shared) return;
  const { extApi } = Shared;

  const MAX_CACHED_VIDEOS_PER_TAB = 6;
  // Map<tabId, Map<videoId, scheduleObj>>
  const tabSchedules = new Map();

  // Serialize counter writes in MV3 service worker (no debounce timer lost across rapid sleep)
  let countChain = Promise.resolve();

  function recordBlockedCount(delta) {
    const inc = Number(delta);
    if (!Number.isFinite(inc) || inc <= 0) return Promise.resolve();
    countChain = countChain.then(async () => {
      const data = await extApi.storageGet(['totalBlockedCount']);
      const current = (typeof data.totalBlockedCount === 'number' && Number.isFinite(data.totalBlockedCount))
        ? data.totalBlockedCount
        : 0;
      await extApi.storageSet({ totalBlockedCount: current + Math.floor(inc) });
    }).catch(() => {});
    return countChain;
  }

  function storeTabSchedule(tabId, schedule) {
    if (tabId === undefined || tabId === null || tabId < 0) return;
    if (!schedule) {
      tabSchedules.delete(tabId);
      return;
    }
    if (!schedule.videoId) return;
    let map = tabSchedules.get(tabId);
    if (!map) {
      map = new Map();
      tabSchedules.set(tabId, map);
    }
    map.set(schedule.videoId, schedule);
    if (map.size > MAX_CACHED_VIDEOS_PER_TAB) {
      const oldestKey = map.keys().next().value;
      map.delete(oldestKey);
    }
  }

  function hasYouTubeVideoUrl(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return false;
    try {
      const u = new URL(urlStr);
      const host = u.hostname.toLowerCase();
      const isYt = host === 'youtu.be' || host.endsWith('.youtube.com') || host.endsWith('.youtube-nocookie.com');
      if (!isYt) return false;
      if (host === 'youtu.be') return u.pathname.length > 1;
      if (u.searchParams.get('v')) return true;
      return /^\/(?:shorts|embed|live)\/[a-zA-Z0-9_-]{6,}/.test(u.pathname);
    } catch (e) {
      return false;
    }
  }

  if (extApi.raw && extApi.raw.tabs && extApi.raw.tabs.onRemoved) {
    extApi.raw.tabs.onRemoved.addListener((tabId) => {
      tabSchedules.delete(tabId);
    });
  }
  if (extApi.raw && extApi.raw.tabs && extApi.raw.tabs.onUpdated) {
    extApi.raw.tabs.onUpdated.addListener((tabId, changeInfo) => {
      if (changeInfo && typeof changeInfo.url === 'string' && !hasYouTubeVideoUrl(changeInfo.url)) {
        tabSchedules.delete(tabId);
      }
    });
  }

  extApi.onRuntimeMessage((request, sender) => {
    if (!request || typeof request.action !== 'string') return undefined;

    switch (request.action) {
      case 'cleanwebTimedTextSchedule': {
        if (sender && sender.tab && sender.tab.id !== undefined) {
          storeTabSchedule(sender.tab.id, request.schedule || null);
        }
        return { ok: true };
      }

      case 'getTimedTextSchedule': {
        if (!sender || !sender.tab) return { schedule: null };
        const map = tabSchedules.get(sender.tab.id);
        const schedule = (map && request.videoId) ? (map.get(request.videoId) || null) : null;
        return { schedule };
      }

      case 'getTabTurboStatus': {
        const tabId = (typeof request.tabId === 'number') ? request.tabId : (sender && sender.tab ? sender.tab.id : -1);
        const map = tabSchedules.get(tabId);
        return { turboActive: Boolean(map && map.size > 0) };
      }

      case 'incrementBlockedCount':
        return recordBlockedCount(request.delta).then(() => ({ ok: true }));

      case 'setTabMute': {
        if (!sender || !sender.tab || sender.tab.id === undefined) return { ok: false };
        return extApi.updateTabMute(sender.tab.id, Boolean(request.muted)).then(ok => ({ ok }));
      }

      case 'openOptionsPage':
        return extApi.openOptionsPage().then(() => ({ ok: true }));

      default:
        return undefined;
    }
  });
})();

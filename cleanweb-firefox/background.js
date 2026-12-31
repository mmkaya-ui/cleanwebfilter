// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb v3 (Gecko Edition) - Network-Layer Subtitle Processor & Tab Coordinator
 *
 * Uses Gecko's `browser.webRequest.filterResponseData` to:
 * 1. Sanitize YouTube `/api/timedtext` payloads (`json3`, `srv3` XML, classic XML, `WebVTT`)
 *    BEFORE the player renders them (0 ms flicker, 0 DOM scanning inside the player).
 * 2. Compute word-level (when `tOffsetMs` / `<s t>` / VTT inline timestamps exist) or cue-level
 *    mute schedules for millisecond-accurate, zero-stutter audio muting via `timedtext.js`.
 * 3. Merge rolling live-stream chunks (`sq` parameter) and serialize blocked-count persistence.
 */

(function () {
  'use strict';

  const Shared = (typeof CleanWebShared !== 'undefined')
    ? CleanWebShared
    : (typeof require === 'function' ? require('./shared.js') : null);

  const TimedText = (typeof CleanWebTimedText !== 'undefined')
    ? CleanWebTimedText
    : (typeof require === 'function' ? require('./timedtext.js') : null);

  const {
    DEFAULT_SETTINGS,
    isDomainExcluded,
    normalizeSettings,
    mergeIntervals,
    extApi
  } = Shared;

  const {
    processTimedTextPayload,
    resolveEffectiveIntervals
  } = TimedText;

  const MAX_PAYLOAD_BYTES = 10 * 1024 * 1024; // 10 MB safety ceiling for Android memory hygiene
  const LIVE_WINDOW_MS = 90000;
  const MAX_CACHED_VIDEOS_PER_TAB = 6;

  let cfg = normalizeSettings(DEFAULT_SETTINGS);
  let settingsLoaded = false;

  // Map<tabId, Map<videoId, scheduleObj>>
  const tabSchedules = new Map();

  // Promise-serialized blocked-count persistence (zero lost writes across concurrent frames/tabs)
  let countChain = Promise.resolve();

  const settingsReady = (async () => {
    const raw = await extApi.storageGet([
      'enabled', 'filterMode', 'preserveFirst', 'censorChar',
      'filterPageText', 'filterLanguages', 'customBlockedWords', 'customAllowedWords',
      'muteAudio', 'unmuteDelay', 'experimentalWordTiming', 'expBeforeMs', 'expAfterMs',
      'whitelistedDomains', 'totalBlockedCount', 'language'
    ]);
    cfg = normalizeSettings(raw);
    settingsLoaded = true;
  })();

  extApi.onStorageChanged((changes, area) => {
    if (area !== 'local' || !changes) return;
    const patch = Object.assign({}, cfg);
    for (const key of Object.keys(changes)) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) {
        patch[key] = changes[key].newValue;
      }
    }
    cfg = normalizeSettings(patch);
  });

  function extractHost(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return '';
    try {
      return new URL(urlStr).hostname.toLowerCase();
    } catch (e) {
      return '';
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

  function isRequestExcluded(details, parsedUrl) {
    if (isDomainExcluded(parsedUrl.hostname, cfg.whitelistedDomains)) return true;
    const originHost = extractHost(details.originUrl || details.documentUrl);
    if (originHost && isDomainExcluded(originHost, cfg.whitelistedDomains)) return true;
    if (Array.isArray(details.frameAncestors)) {
      for (let i = 0; i < details.frameAncestors.length; i++) {
        const ancHost = extractHost(details.frameAncestors[i] && details.frameAncestors[i].url);
        if (ancHost && isDomainExcluded(ancHost, cfg.whitelistedDomains)) return true;
      }
    }
    return false;
  }

  function storeTabSchedule(tabId, schedule, isLiveChunk) {
    if (tabId < 0 || !schedule || !schedule.videoId) return schedule;
    let map = tabSchedules.get(tabId);
    if (!map) {
      map = new Map();
      tabSchedules.set(tabId, map);
    }

    let finalSchedule = schedule;
    if (isLiveChunk) {
      const prev = map.get(schedule.videoId);
      if (prev && Array.isArray(prev.baseIntervals)) {
        const combined = mergeIntervals(prev.baseIntervals.concat(schedule.baseIntervals), 60);
        const latestEnd = combined.length > 0 ? combined[combined.length - 1][1] : 0;
        const pruned = latestEnd > LIVE_WINDOW_MS
          ? combined.filter(iv => iv[1] >= latestEnd - LIVE_WINDOW_MS)
          : combined;
        const prevWordSpans = Array.isArray(prev.wordTimeSpans) ? prev.wordTimeSpans : [];
        const curWordSpans = Array.isArray(schedule.wordTimeSpans) ? schedule.wordTimeSpans : [];
        const combinedWordSpans = mergeIntervals(prevWordSpans.concat(curWordSpans), 0);
        const prunedWordSpans = latestEnd > LIVE_WINDOW_MS
          ? combinedWordSpans.filter(iv => iv[1] >= latestEnd - LIVE_WINDOW_MS)
          : combinedWordSpans;
        finalSchedule = Object.assign({}, schedule, {
          baseIntervals: pruned,
          wordTimeSpans: prunedWordSpans,
          intervals: resolveEffectiveIntervals({ baseIntervals: pruned, wordTimeSpans: prunedWordSpans }, cfg),
          wordLevel: Boolean(prev.wordLevel || schedule.wordLevel)
        });
      }
    }

    map.set(schedule.videoId, finalSchedule);
    if (map.size > MAX_CACHED_VIDEOS_PER_TAB) {
      const oldestKey = map.keys().next().value;
      map.delete(oldestKey);
    }
    return finalSchedule;
  }

  function concatUint8Arrays(chunks, totalLength) {
    const out = new Uint8Array(totalLength);
    let offset = 0;
    for (let i = 0; i < chunks.length; i++) {
      out.set(chunks[i], offset);
      offset += chunks[i].byteLength;
    }
    return out;
  }

  function recordBlockedCount(delta) {
    const inc = Number(delta);
    if (!Number.isFinite(inc) || inc <= 0) return Promise.resolve();
    const toAdd = Math.floor(inc);
    countChain = countChain.then(async () => {
      await settingsReady;
      const data = await extApi.storageGet(['totalBlockedCount']);
      const current = (typeof data.totalBlockedCount === 'number' && Number.isFinite(data.totalBlockedCount))
        ? data.totalBlockedCount
        : 0;
      const next = current + toAdd;
      cfg.totalBlockedCount = next;
      await extApi.storageSet({ totalBlockedCount: next });
    }).catch(() => {});
    return countChain;
  }

  // Gecko `webRequest.filterResponseData` hook
  const rawExt = extApi.raw;
  if (rawExt && rawExt.webRequest && typeof rawExt.webRequest.filterResponseData === 'function') {
    rawExt.webRequest.onBeforeRequest.addListener(
      (details) => {
        if (settingsLoaded && !cfg.enabled) return;

        let parsedUrl;
        try {
          parsedUrl = new URL(details.url);
        } catch (e) {
          return;
        }

        if (settingsLoaded && isRequestExcluded(details, parsedUrl)) return;

        const videoId = parsedUrl.searchParams.get('v') || '';
        const sqParam = parsedUrl.searchParams.get('sq') || '';
        const isLiveChunk = Boolean(sqParam);

        const filter = rawExt.webRequest.filterResponseData(details.requestId);
        const chunks = [];
        let totalBytes = 0;
        let passthrough = false;

        filter.ondata = (event) => {
          const buf = new Uint8Array(event.data);
          if (passthrough) {
            filter.write(buf);
            return;
          }
          totalBytes += buf.byteLength;
          if (totalBytes > MAX_PAYLOAD_BYTES) {
            passthrough = true;
            for (let i = 0; i < chunks.length; i++) filter.write(chunks[i]);
            chunks.length = 0;
            filter.write(buf);
            return;
          }
          chunks.push(buf);
        };

        filter.onstop = async () => {
          if (passthrough || totalBytes === 0) {
            try { filter.close(); } catch (e) {}
            return;
          }

          const rawBytes = concatUint8Arrays(chunks, totalBytes);
          chunks.length = 0;

          try {
            if (!settingsLoaded) await settingsReady;

            if (!cfg.enabled || isRequestExcluded(details, parsedUrl)) {
              filter.write(rawBytes);
              filter.close();
              return;
            }

            const rawText = new TextDecoder('utf-8').decode(rawBytes);
            const result = processTimedTextPayload(rawText, details.url, cfg);

            if (result.modifiedText !== rawText) {
              filter.write(new TextEncoder().encode(result.modifiedText));
            } else {
              filter.write(rawBytes);
            }
            filter.close();

            if (result.format !== 'unknown' && details.tabId >= 0) {
              const scheduleKey = `${videoId}|${result.lang}|${result.format}|${sqParam || 'vod'}`;
              const stored = storeTabSchedule(details.tabId, {
                videoId,
                scheduleKey,
                lang: result.lang,
                format: result.format,
                wordLevel: result.wordLevel,
                baseIntervals: result.baseIntervals,
                wordTimeSpans: result.wordTimeSpans,
                intervals: result.intervals,
                blockedCount: result.blockedCount,
                ts: Date.now()
              }, isLiveChunk);

              extApi.sendTabMessage(details.tabId, {
                action: 'cleanwebTimedTextSchedule',
                schedule: stored
              });
            }
          } catch (err) {
            try {
              filter.write(rawBytes);
              filter.close();
            } catch (e2) {}
          }
        };

        filter.onerror = () => {
          chunks.length = 0;
          try { filter.close(); } catch (e) {}
        };
      },
      {
        urls: [
          'https://*.youtube.com/api/timedtext*',
          'https://*.youtube-nocookie.com/api/timedtext*'
        ]
      },
      ['blocking']
    );
  }

  if (rawExt && rawExt.tabs && rawExt.tabs.onRemoved) {
    rawExt.tabs.onRemoved.addListener((tabId) => {
      tabSchedules.delete(tabId);
    });
  }
  if (rawExt && rawExt.tabs && rawExt.tabs.onUpdated) {
    rawExt.tabs.onUpdated.addListener((tabId, changeInfo) => {
      if (changeInfo && typeof changeInfo.url === 'string' && !hasYouTubeVideoUrl(changeInfo.url)) {
        tabSchedules.delete(tabId);
      }
    });
  }

  // Unified Promise-safe runtime message router
  extApi.onRuntimeMessage((request, sender) => {
    if (!request || typeof request.action !== 'string') return undefined;

    switch (request.action) {
      case 'cleanwebTimedTextSchedule': {
        if (sender && sender.tab && sender.tab.id !== undefined) {
          if (!request.schedule) {
            tabSchedules.delete(sender.tab.id);
          } else {
            storeTabSchedule(sender.tab.id, request.schedule, false);
          }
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

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      ...TimedText,
      storeTabSchedule,
      _tabSchedules: tabSchedules
    };
  }
})();

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb - 3-Tier Hybrid Filtering & Zero-Stutter Video Audio Muting Engine
 *
 * - Tier 1 (YouTube Network-Layer Turbo — 0 DOM scans inside player): executes O(log N) binary-search
 *   + playbackRate-aware mute schedules from Gecko `webRequest.filterResponseData` or MV3 `timedtext-hook.js`.
 * - Tier 2 (HTML5 TextTrack): hooks `<track>` `cuechange` events for native caption streams.
 * - Tier 3 (Smart DOM Fallback): site-profiled fast selectors for Netflix, Prime Video, Disney+,
 *   and other players with instant audio muting.
 * - General Web / Comments: 4.5 ms time-sliced `requestIdleCallback` with O(1) idle queue,
 *   O(1) code editor guard, and live `<html lang>` context detection.
 */

(function () {
  'use strict';

  const Shared = (typeof CleanWebShared !== 'undefined') ? CleanWebShared : null;
  if (!Shared) return;

  const TimedText = (typeof CleanWebTimedText !== 'undefined') ? CleanWebTimedText : null;

  const {
    DEFAULT_SETTINGS,
    normalizeSettings,
    isDomainExcluded,
    mergeIntervals,
    extApi
  } = Shared;

  let cfg = normalizeSettings(DEFAULT_SETTINGS);
  let settingsLoaded = false;
  let resolveSettingsReady = null;
  const settingsReady = new Promise((resolve) => {
    resolveSettingsReady = resolve;
  });

  let isActive = false;
  let pageBlockedCount = 0;
  let observer = null;
  let langObserver = null;
  let mediaEventsBound = false;
  let youtubeEventsBound = false;

  // O(1) time-sliced idle queue (never blocks video playback)
  let pendingQueue = [];
  let queueHead = 0;
  const pendingSet = new Set();
  let idleScheduled = false;
  let activeWalker = null;
  const FRAME_BUDGET_MS = 4.5;

  // Tier 1: Network-layer YouTube TimedText schedule state
  const LIVE_WINDOW_MS = 90000;
  let activeSchedule = null; // { videoId, scheduleKey, baseIntervals, wordTimeSpans, intervals, format, wordLevel, lang }
  let effectiveIntervals = [];
  let scheduleTimer = null;
  let tier1NextTransitionMs = Infinity;
  let tier1LastCheckedMs = -1;
  let lastYouTubeVideoId = '';
  const countedScheduleKeys = new Set();

  // Tier 2: Sub-cue experimental word-time scheduler for HTML5 TextTrack VTTCues
  let trackSubCueTimer = null;
  let trackSubCueIntervals = [];
  let trackSubCueWordSpans = [];
  let trackSubCueNextTransitionMs = Infinity;
  let trackSubCueLastCheckedMs = -1;

  // Single Mute Coordinator state (eliminates Tier 1 vs Tier 2/3 mute races)
  let tier1Muted = false;
  let domMuted = false;
  let lastProfanityMutedAt = 0;
  const MIN_MUTE_HOLD_MS = 450;
  let muteSafetyTimer = null;
  let unmuteTimer = null;
  let activePlayingVideo = null;
  let lastShadowMediaScanAt = 0;
  const cachedShadowMedia = new Set();
  const knownSubtitleContainers = new Set();

  const currentHostname = (window.location.hostname || '').toLowerCase();
  const IS_YOUTUBE = (
    currentHostname === 'youtu.be' ||
    currentHostname.endsWith('youtube.com') ||
    currentHostname.endsWith('youtube-nocookie.com')
  );

  const pageLangContext = {
    pageLang: (document.documentElement && document.documentElement.lang || '').toLowerCase()
  };

  function refreshPageLang() {
    pageLangContext.pageLang = (document.documentElement && document.documentElement.lang || '').toLowerCase();
  }

  function buildRuleContext(overrideLang) {
    return {
      pageLang: (typeof overrideLang === 'string' && overrideLang) ? overrideLang.toLowerCase() : pageLangContext.pageLang,
      filterLanguages: cfg.filterLanguages,
      customBlockedWords: cfg.customBlockedWords,
      customAllowedWords: cfg.customAllowedWords
    };
  }

  function extractHost(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return '';
    try {
      return new URL(urlStr).hostname.toLowerCase();
    } catch (e) {
      return '';
    }
  }

  function isPageOrAncestorExcluded() {
    if (isDomainExcluded(currentHostname, cfg.whitelistedDomains)) return true;
    try {
      const ancestors = window.location && window.location.ancestorOrigins;
      if (ancestors && ancestors.length > 0) {
        for (let i = 0; i < ancestors.length; i++) {
          const ancHost = extractHost(ancestors[i]);
          if (ancHost && isDomainExcluded(ancHost, cfg.whitelistedDomains)) return true;
        }
      }
    } catch (e) {}
    try {
      if (window.top !== window.self && document.referrer) {
        const refHost = extractHost(document.referrer);
        if (refHost && isDomainExcluded(refHost, cfg.whitelistedDomains)) return true;
      }
    } catch (e) {}
    return false;
  }

  function isActiveOnPage() {
    return cfg.enabled && !isPageOrAncestorExcluded();
  }

  // Register MV3 MAIN-world timedtext bridge synchronously at document_start before storage awaits
  let bridgePort = null;
  let bridgeAcked = false;
  let hookReadyListener = null;
  const pendingBridgePorts = [];

  async function handleBridgeMessage(ev, portRef) {
    const data = ev && ev.data;
    if (!data) return;

    if (data.type === '__cleanweb_port_ack__') {
      if (bridgeAcked) return;
      bridgeAcked = true;
      bridgePort = portRef || bridgePort;
      if (hookReadyListener) {
        window.removeEventListener('__cleanweb_hook_ready__', hookReadyListener);
        hookReadyListener = null;
      }
      for (let i = 0; i < pendingBridgePorts.length; i++) {
        const p = pendingBridgePorts[i];
        if (p !== bridgePort) {
          try { p.close(); } catch (e) {}
        }
      }
      pendingBridgePorts.length = 0;
      return;
    }

    if (typeof data.id !== 'number') return;
    const rawText = typeof data.rawText === 'string' ? data.rawText : '';
    const urlStr = typeof data.url === 'string' ? data.url : '';
    const activePort = portRef || bridgePort;

    const reply = (filteredText) => {
      if (!activePort) return;
      try {
        activePort.postMessage({ id: data.id, filteredText });
      } catch (e) {}
    };

    if (!TimedText || !rawText) {
      reply(rawText);
      return;
    }

    try {
      if (!settingsLoaded) await settingsReady;

      if (!cfg.enabled || isPageOrAncestorExcluded()) {
        reply(rawText);
        return;
      }

      const result = TimedText.processTimedTextPayload(rawText, urlStr, cfg);
      reply(result.modifiedText);

      if (result.format !== 'unknown') {
        let videoId = '';
        let sqParam = '';
        try {
          const parsedUrl = new URL(urlStr);
          videoId = parsedUrl.searchParams.get('v') || '';
          sqParam = parsedUrl.searchParams.get('sq') || '';
        } catch (e) {}
        if (!videoId) videoId = getCurrentYouTubeVideoId();

        const isLiveChunk = Boolean(sqParam);
        const scheduleKey = `${videoId}|${result.lang}|${result.format}|${sqParam || 'vod'}`;
        let baseIntervals = result.baseIntervals;
        let wordTimeSpans = Array.isArray(result.wordTimeSpans) ? result.wordTimeSpans : [];
        let intervals = result.intervals;
        let wordLevel = result.wordLevel;

        if (
          isLiveChunk &&
          activeSchedule &&
          activeSchedule.videoId === videoId &&
          Array.isArray(activeSchedule.baseIntervals)
        ) {
          const combined = mergeIntervals(activeSchedule.baseIntervals.concat(baseIntervals), 60);
          const latestEnd = combined.length > 0 ? combined[combined.length - 1][1] : 0;
          baseIntervals = latestEnd > LIVE_WINDOW_MS
            ? combined.filter(iv => iv[1] >= latestEnd - LIVE_WINDOW_MS)
            : combined;
          const prevSpans = Array.isArray(activeSchedule.wordTimeSpans) ? activeSchedule.wordTimeSpans : [];
          const combinedSpans = mergeIntervals(prevSpans.concat(wordTimeSpans), 0);
          wordTimeSpans = latestEnd > LIVE_WINDOW_MS
            ? combinedSpans.filter(iv => iv[1] >= latestEnd - LIVE_WINDOW_MS)
            : combinedSpans;
          intervals = TimedText.resolveEffectiveIntervals({ baseIntervals, wordTimeSpans }, cfg);
          wordLevel = Boolean(activeSchedule.wordLevel || wordLevel);
        }

        const schedule = {
          videoId,
          scheduleKey,
          lang: result.lang,
          format: result.format,
          wordLevel,
          baseIntervals,
          wordTimeSpans,
          intervals,
          blockedCount: result.blockedCount,
          ts: Date.now()
        };

        applyIncomingSchedule(schedule);
        extApi.sendRuntimeMessage({ action: 'cleanwebTimedTextSchedule', schedule });
      }
    } catch (e) {
      reply(rawText);
    }
  }

  function initTimedTextBridge() {
    if (!IS_YOUTUBE || !TimedText) return;
    if (typeof MessageChannel !== 'function' || typeof window.postMessage !== 'function') return;

    const sendPort = () => {
      if (bridgeAcked) return;
      try {
        const ch = new MessageChannel();
        const port1 = ch.port1;
        bridgePort = port1;
        pendingBridgePorts.push(port1);
        port1.onmessage = (ev) => handleBridgeMessage(ev, port1);
        if (typeof port1.start === 'function') port1.start();
        window.postMessage({ type: '__cleanweb_port__' }, '*', [ch.port2]);
      } catch (e) {}
    };

    hookReadyListener = sendPort;
    sendPort();
    window.addEventListener('__cleanweb_hook_ready__', hookReadyListener, { once: true });
  }

  initTimedTextBridge();

  const SKIPPED_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE',
    'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
    'CODE', 'PRE', 'KBD', 'SAMP', 'VAR',
    'SVG', 'MATH', 'CANVAS', 'AUDIO', 'VIDEO', 'IFRAME'
  ]);

  const CODE_CONTAINER_SELECTOR = '.CodeMirror, .monaco-editor, .cm-editor, .blob-code, .react-code-text, [data-testid="read-only-cursor-text-area"]';

  const _liveCodeCollections = [
    document.getElementsByClassName('blob-code'),
    document.getElementsByClassName('react-code-text'),
    document.getElementsByClassName('CodeMirror'),
    document.getElementsByClassName('monaco-editor'),
    document.getElementsByClassName('cm-editor')
  ];

  function hasCodeEditorOnPage() {
    for (let i = 0; i < _liveCodeCollections.length; i++) {
      if (_liveCodeCollections[i].length > 0) return true;
    }
    return false;
  }

  const KNOWN_SITE_PROFILES = [
    {
      match: () => IS_YOUTUBE,
      selectors: '.ytp-caption-window-container, .caption-window, .ytp-caption-segment',
      allowGeometricFallback: false,
      checkShadowMedia: false
    },
    {
      match: h => h.endsWith('netflix.com'),
      selectors: '.player-timedtext, [data-uia="player-timedtext"], .timedtext-container, .player-timedtext-text-container',
      allowGeometricFallback: false,
      checkShadowMedia: false
    },
    {
      match: h => h.endsWith('primevideo.com') || h.includes('.amazon.'),
      selectors: '.atvwebplayersdk-captions-text, [class*="atvwebplayersdk-captions"], .timedTextOverlay, .timed-text-override-region, .f35bt6a',
      allowGeometricFallback: false,
      checkShadowMedia: false
    },
    {
      match: h => h.endsWith('disneyplus.com'),
      selectors: '.dss-subtitle-renderer, .dss-subtitle-renderer-cue, .dss-subtitle-renderer-line, .hive-subtitle-renderer',
      allowGeometricFallback: false,
      checkShadowMedia: true
    },
    {
      match: h => h.endsWith('github.com') || h.endsWith('gitlab.com') || h.endsWith('reddit.com') || h === 'x.com' || h.endsWith('twitter.com') || h.endsWith('stackoverflow.com') || h.endsWith('wikipedia.org'),
      selectors: '.vjs-text-track-cue, .plyr__caption',
      allowGeometricFallback: false,
      checkShadowMedia: false
    }
  ];

  const activeSiteProfile = KNOWN_SITE_PROFILES.find(p => p.match(currentHostname)) || null;

  const FULL_EXPLICIT_SUBTITLE_SELECTORS = [
    '.ytp-caption-window-container', '#ytp-caption-window-container', '.caption-window', '.ytp-caption-segment',
    '.player-timedtext', '[data-uia="player-timedtext"]', '.timedtext-container',
    '.timedTextOverlay', '.atvwebplayersdk-captions-text',
    '.dss-subtitle-renderer', '.dss-subtitle-renderer-cue', '.hive-subtitle-renderer',
    '.CaptionBox', '.ClosedCaption', '.caption-text-box', '[data-testid="caption-window"]',
    '.apple-tv-plus-captions', '.TimedTextOverlay', '.vtt-captions', '.vp-captions',
    '.teletext-container', '[data-t="subtitles"]', '.libjass-subs',
    '.bmpui-ui-subtitle-overlay', '.bmpui-subtitle-region-container', '.bmpui-ui-subtitle-label',
    '.fp-captions', '.rmp-cc-area', '.rmp-cc-container', '.art-subtitle', '.dplayer-subtitle',
    '.vjs-text-track-display', '.vjs-text-track-cue', '.jw-text-track-display', '.jw-text-track-cue',
    '.jw-captions', '.plyr__captions', '.plyr__caption', '.shaka-text-container',
    '.mejs__captions-text', '.mejs__captions-layer', '.media-captions', '[data-media-captions]',
    '[data-cleanweb-sub="1"]'
  ].join(',');

  const GENERIC_SUBTITLE_SELECTORS = [
    '[class*="caption"]', '[class*="subtitle"]', '[class*="timedtext"]',
    '[id*="caption"]', '[id*="subtitle"]',
    '[data-testid*="subtitle" i]', '[data-testid*="caption" i]',
    '[data-cleanweb-sub="1"]'
  ].join(',');

  const ACTIVE_SUBTITLE_SELECTOR = activeSiteProfile
    ? activeSiteProfile.selectors
    : (FULL_EXPLICIT_SUBTITLE_SELECTORS + ',' + GENERIC_SUBTITLE_SELECTORS);

  const ALLOW_GEOMETRIC_FALLBACK = activeSiteProfile ? activeSiteProfile.allowGeometricFallback : true;
  const CHECK_SHADOW_MEDIA = activeSiteProfile ? activeSiteProfile.checkShadowMedia : true;

  const SUBTITLE_HINT_RE = /caption|subtitle|timedtext|cue|text-track|shaka-text|teletext/i;

  const PLAYER_CHROME_UI_SELECTORS = [
    '.ytp-chrome-bottom', '.ytp-chrome-top', '.ytp-settings-menu', '.ytp-panel', '.ytp-tooltip',
    '.vjs-control-bar', '.plyr__controls', '.jw-controlbar', '[role="slider"]'
  ].join(',');

  const NON_SUBTITLE_UI_SELECTORS = [
    'ytd-comments', 'ytd-watch-next-secondary-results-renderer', 'ytd-rich-grid-media',
    'ytd-compact-video-renderer', 'ytd-watch-metadata', '#comments', '#secondary',
    '#related', '#below', 'article', 'nav', 'header', 'footer', 'aside',
    PLAYER_CHROME_UI_SELECTORS,
    'button', '[role="button"]', '[role="menuitem"]'
  ].join(',');

  function getCurrentYouTubeVideoId() {
    if (!IS_YOUTUBE) return '';
    try {
      const url = new URL(window.location.href);
      const v = url.searchParams.get('v');
      if (v) return v;
      const m = url.pathname.match(/^\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{6,})/);
      if (m) return m[1];
    } catch (e) {}
    return '';
  }

  function hasActiveTier1Schedule() {
    if (!isActive || !IS_YOUTUBE || !activeSchedule) return false;
    const curVid = getCurrentYouTubeVideoId();
    if (activeSchedule.videoId && curVid && activeSchedule.videoId !== curVid) {
      return false;
    }
    return true;
  }

  function rebuildEffectiveIntervals() {
    if (!activeSchedule) {
      effectiveIntervals = [];
      return;
    }
    if (TimedText && typeof TimedText.resolveEffectiveIntervals === 'function') {
      effectiveIntervals = TimedText.resolveEffectiveIntervals(activeSchedule, cfg);
    } else if (Array.isArray(activeSchedule.baseIntervals)) {
      const delay = cfg.unmuteDelay;
      effectiveIntervals = mergeIntervals(
        activeSchedule.baseIntervals.map(([s, e]) => [s, e + delay])
      );
    } else if (Array.isArray(activeSchedule.intervals)) {
      effectiveIntervals = activeSchedule.intervals;
    } else {
      effectiveIntervals = [];
    }
    tier1NextTransitionMs = Infinity;
    tier1LastCheckedMs = -1;
  }

  function clearTrackSubCueTimer() {
    if (trackSubCueTimer) {
      clearTimeout(trackSubCueTimer);
      trackSubCueTimer = null;
    }
    trackSubCueNextTransitionMs = Infinity;
  }

  function clearTrackSubCueSchedule(video) {
    clearTrackSubCueTimer();
    trackSubCueIntervals = [];
    trackSubCueWordSpans = [];
    trackSubCueLastCheckedMs = -1;
    if (!hasActiveTier1Schedule() && tier1Muted) {
      setScheduleMuteState(video || getActiveVideo(null), false);
    }
  }

  function syncTrackSubCueSchedule(video) {
    clearTrackSubCueTimer();
    const v = video || getActiveVideo(null);
    if (!isActive || !cfg.muteAudio || !cfg.experimentalWordTiming || hasActiveTier1Schedule()) {
      if (!hasActiveTier1Schedule() && tier1Muted) setScheduleMuteState(v, false);
      return;
    }
    if (!v || !v.isConnected || trackSubCueIntervals.length === 0 || v.paused || v.ended) {
      if (!hasActiveTier1Schedule() && tier1Muted) setScheduleMuteState(v, false);
      return;
    }

    const nowMs = v.currentTime * 1000;
    const rate = (v.playbackRate && v.playbackRate > 0) ? v.playbackRate : 1;
    trackSubCueLastCheckedMs = nowMs;

    let lo = 0;
    let hi = trackSubCueIntervals.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (trackSubCueIntervals[mid][1] <= nowMs) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    if (lo >= trackSubCueIntervals.length) {
      setScheduleMuteState(v, false);
      trackSubCueNextTransitionMs = Infinity;
      return;
    }

    const [startMs, endMs] = trackSubCueIntervals[lo];
    if (nowMs >= startMs && nowMs < endMs) {
      setScheduleMuteState(v, true);
      trackSubCueNextTransitionMs = endMs;
      const waitWallMs = Math.max(15, Math.min(15000, (endMs - nowMs) / rate + 10));
      trackSubCueTimer = setTimeout(() => syncTrackSubCueSchedule(v), waitWallMs);
    } else {
      setScheduleMuteState(v, false);
      trackSubCueNextTransitionMs = startMs;
      const waitWallMs = Math.max(15, Math.min(15000, (startMs - nowMs) / rate));
      trackSubCueTimer = setTimeout(() => syncTrackSubCueSchedule(v), waitWallMs);
    }
  }

  function getAllMediaElements(includeAudio = true) {
    const results = [];
    const videos = document.getElementsByTagName('video');
    for (let i = 0; i < videos.length; i++) results.push(videos[i]);

    if (includeAudio) {
      const audios = document.getElementsByTagName('audio');
      for (let i = 0; i < audios.length; i++) results.push(audios[i]);
    }

    if (CHECK_SHADOW_MEDIA && results.length === 0) {
      const now = Date.now();
      if (now - lastShadowMediaScanAt > 3000) {
        lastShadowMediaScanAt = now;
        cachedShadowMedia.clear();
        const tagFilter = includeAudio ? 'video, audio' : 'video';
        const candidates = document.querySelectorAll('[class*="player"], [id*="player"], [class*="video"], [id*="video"]');
        for (let i = 0; i < candidates.length; i++) {
          const sr = candidates[i].shadowRoot;
          if (sr) {
            const inner = sr.querySelectorAll(tagFilter);
            for (let j = 0; j < inner.length; j++) cachedShadowMedia.add(inner[j]);
          }
        }
      }
      for (const m of cachedShadowMedia) {
        if (m.isConnected && !results.includes(m)) results.push(m);
      }
    }

    return results;
  }

  // =========================================================================
  // TIER 1: ZERO-CPU BINARY-SEARCH MILLISECOND MUTE SCHEDULER
  // =========================================================================

  function clearScheduleTimer() {
    if (scheduleTimer) {
      clearTimeout(scheduleTimer);
      scheduleTimer = null;
    }
    tier1NextTransitionMs = Infinity;
  }

  function setScheduleMuteState(video, shouldMute) {
    if (shouldMute) {
      if (!video || !video.isConnected) return;
      if (!tier1Muted) {
        tier1Muted = true;
        if (video._cleanwebPreFilterMuted === undefined) {
          video._cleanwebPreFilterMuted = video.muted;
        }
      }
      if (!video.muted) video.muted = true;
      return;
    }

    if (tier1Muted) {
      tier1Muted = false;
      if (!domMuted) {
        if (video && video.isConnected) {
          video.muted = Boolean(video._cleanwebPreFilterMuted);
          video._cleanwebPreFilterMuted = undefined;
        } else {
          const media = getAllMediaElements(false);
          for (let i = 0; i < media.length; i++) {
            if (media[i]._cleanwebPreFilterMuted !== undefined) {
              media[i].muted = Boolean(media[i]._cleanwebPreFilterMuted);
              media[i]._cleanwebPreFilterMuted = undefined;
            }
          }
        }
      }
    }
  }

  /**
   * O(log N) binary search over `effectiveIntervals`, arming a single playbackRate-aware timer
   * at the exact next mute/unmute transition.
   */
  function syncTier1Schedule(video) {
    clearScheduleTimer();

    const v = video || getActiveVideo(null);
    if (!isActive || !cfg.muteAudio || !hasActiveTier1Schedule()) {
      if (tier1Muted) setScheduleMuteState(v, false);
      return;
    }
    if (!v || !v.isConnected) return;

    if (effectiveIntervals.length === 0 || v.paused || v.ended) {
      if (tier1Muted) setScheduleMuteState(v, false);
      return;
    }

    const nowMs = v.currentTime * 1000;
    const rate = (v.playbackRate && v.playbackRate > 0) ? v.playbackRate : 1;
    tier1LastCheckedMs = nowMs;

    // Binary search: first interval whose endMs > nowMs
    let lo = 0;
    let hi = effectiveIntervals.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (effectiveIntervals[mid][1] <= nowMs) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    if (lo >= effectiveIntervals.length) {
      setScheduleMuteState(v, false);
      tier1NextTransitionMs = Infinity;
      return;
    }

    const [startMs, endMs] = effectiveIntervals[lo];
    if (nowMs >= startMs && nowMs < endMs) {
      setScheduleMuteState(v, true);
      tier1NextTransitionMs = endMs;
      const waitWallMs = Math.max(15, Math.min(15000, (endMs - nowMs) / rate + 10));
      scheduleTimer = setTimeout(() => syncTier1Schedule(v), waitWallMs);
    } else {
      setScheduleMuteState(v, false);
      tier1NextTransitionMs = startMs;
      const waitWallMs = Math.max(15, Math.min(15000, (startMs - nowMs) / rate));
      scheduleTimer = setTimeout(() => syncTier1Schedule(v), waitWallMs);
    }
  }

  function applyIncomingSchedule(schedule) {
    if (!isActive || !schedule) return;
    const curVid = getCurrentYouTubeVideoId();
    if (schedule.videoId && curVid && schedule.videoId !== curVid) return;

    activeSchedule = schedule;
    rebuildEffectiveIntervals();

    const key = schedule.scheduleKey || `${schedule.videoId}|${schedule.lang}|${schedule.format}|${schedule.ts}`;
    if (schedule.blockedCount > 0 && !countedScheduleKeys.has(key)) {
      countedScheduleKeys.add(key);
      if (countedScheduleKeys.size > 40) {
        const firstKey = countedScheduleKeys.values().next().value;
        countedScheduleKeys.delete(firstKey);
      }
      pageBlockedCount += schedule.blockedCount;
      reportBlockedCount(schedule.blockedCount);
    }

    // Hand over from Tier 3 DOM muting cleanly
    if (domMuted) unmuteVideoAudio(getActiveVideo(null));
    syncTier1Schedule(getActiveVideo(null));
  }

  async function requestCachedScheduleForCurrentVideo() {
    if (!isActive || !IS_YOUTUBE) return;
    const vid = getCurrentYouTubeVideoId();
    if (!vid) {
      lastYouTubeVideoId = '';
      pageBlockedCount = 0;
      clearScheduleTimer();
      activeSchedule = null;
      effectiveIntervals = [];
      if (tier1Muted) setScheduleMuteState(getActiveVideo(null), false);
      extApi.sendRuntimeMessage({ action: 'cleanwebTimedTextSchedule', schedule: null });
      return;
    }

    if (lastYouTubeVideoId && lastYouTubeVideoId !== vid) {
      pageBlockedCount = 0;
    }
    lastYouTubeVideoId = vid;

    if (activeSchedule && activeSchedule.videoId === vid) {
      syncTier1Schedule(getActiveVideo(null));
      return;
    }

    clearScheduleTimer();
    if (tier1Muted) setScheduleMuteState(getActiveVideo(null), false);
    activeSchedule = null;
    effectiveIntervals = [];

    const res = await extApi.sendRuntimeMessage({ action: 'getTimedTextSchedule', videoId: vid });
    if (res && res.schedule) {
      applyIncomingSchedule(res.schedule);
    }
  }

  function bindMediaAndNavEvents() {
    if (IS_YOUTUBE && !youtubeEventsBound) {
      youtubeEventsBound = true;
      window.addEventListener('yt-navigate-finish', () => {
        if (isActive) requestCachedScheduleForCurrentVideo();
      });
      window.addEventListener('popstate', () => {
        if (isActive) requestCachedScheduleForCurrentVideo();
      });
    }

    if (mediaEventsBound) return;
    mediaEventsBound = true;

    document.addEventListener('play', (e) => {
      if (!isActive) return;
      const target = (e.composedPath && e.composedPath()[0]) || e.target;
      if (target && (target.tagName === 'VIDEO' || target.tagName === 'AUDIO')) {
        if (target.tagName === 'VIDEO') activePlayingVideo = target;
        if (target.getRootNode && target.getRootNode() instanceof ShadowRoot) {
          cachedShadowMedia.add(target);
        }
        attachVideoListeners(target);
        if (target.tagName === 'VIDEO') {
          hookSingleVideoTracks(target);
          if (IS_YOUTUBE) requestCachedScheduleForCurrentVideo();
        }
        if ((domMuted || tier1Muted) && cfg.muteAudio && !target.muted) {
          target.muted = true;
        }
      }
    }, true);

    document.addEventListener('timeupdate', (e) => {
      if (!isActive) return;
      const target = (e.composedPath && e.composedPath()[0]) || e.target;
      if (target && target.tagName === 'VIDEO' && !target.paused) {
        activePlayingVideo = target;
        if (hasActiveTier1Schedule()) {
          // O(1) fast path: only resync if nearing transition, jumped/seeked, or timer unarmed
          const nowMs = target.currentTime * 1000;
          const jumped = tier1LastCheckedMs >= 0 && (nowMs < tier1LastCheckedMs - 250 || nowMs > tier1LastCheckedMs + 2000);
          const nearBoundary = nowMs >= tier1NextTransitionMs - 80;
          if (!scheduleTimer || jumped || nearBoundary) {
            syncTier1Schedule(target);
          } else {
            tier1LastCheckedMs = nowMs;
          }
        } else if (cfg.experimentalWordTiming && trackSubCueIntervals.length > 0) {
          const nowMs = target.currentTime * 1000;
          const jumped = trackSubCueLastCheckedMs >= 0 && (nowMs < trackSubCueLastCheckedMs - 250 || nowMs > trackSubCueLastCheckedMs + 2000);
          const nearBoundary = nowMs >= trackSubCueNextTransitionMs - 80;
          if (!trackSubCueTimer || jumped || nearBoundary) {
            syncTrackSubCueSchedule(target);
          } else {
            trackSubCueLastCheckedMs = nowMs;
          }
        } else if (domMuted && cfg.muteAudio && !target.muted) {
          target.muted = true;
        }
      }
    }, true);
  }

  // =========================================================================
  // TIER 2 & 3: HTML5 TEXTTRACK + SMART DOM SUBTITLE FALLBACK ENGINE
  // =========================================================================

  function isNodeGeometricallyOverVideo(el) {
    if (!ALLOW_GEOMETRIC_FALLBACK || !el || !el.getBoundingClientRect) return false;
    const video = activePlayingVideo;
    if (!video || video.paused || video.ended || !video.isConnected) return false;

    const vRect = video.getBoundingClientRect();
    if (vRect.width < 150 || vRect.height < 80) return false;

    let eRect = el.getBoundingClientRect();
    if ((eRect.width <= 0 || eRect.height <= 0) && el.parentElement) {
      eRect = el.parentElement.getBoundingClientRect();
    }
    if (eRect.width <= 0 || eRect.height <= 0) return false;
    if (eRect.height > vRect.height * 0.45 || eRect.width > vRect.width * 1.05) return false;

    const horizontallyInside = eRect.left >= vRect.left - 25 && eRect.right <= vRect.right + 25;
    const verticallyInside = eRect.top >= vRect.top - 10 && eRect.bottom <= vRect.bottom + 70;
    return horizontallyInside && verticallyInside;
  }

  function cleanCueText(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function getSubtitleCueContainer(node, allowGeoFallback = false) {
    if (!node) return null;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    if (!el || el === document.body || el === document.documentElement || !el.closest) return null;

    if (activeSiteProfile) {
      const match = el.closest(activeSiteProfile.selectors);
      if (!match) return null;
      let top = match;
      while (top.parentElement && top.parentElement !== document.body) {
        const up = top.parentElement.closest(activeSiteProfile.selectors);
        if (up && up !== document.body && up !== document.documentElement) {
          top = up;
        } else {
          break;
        }
      }
      knownSubtitleContainers.add(top);
      return top;
    }

    if (el.closest(NON_SUBTITLE_UI_SELECTORS)) return null;

    let current = el.closest(FULL_EXPLICIT_SUBTITLE_SELECTORS);
    if (current) {
      while (current.parentElement && current.parentElement !== document.body) {
        const parentMatch = current.parentElement.closest(FULL_EXPLICIT_SUBTITLE_SELECTORS);
        if (parentMatch && parentMatch !== document.body && parentMatch !== document.documentElement) {
          current = parentMatch;
        } else {
          break;
        }
      }
      knownSubtitleContainers.add(current);
      return current;
    }

    const genericMatch = el.closest(GENERIC_SUBTITLE_SELECTORS);
    if (genericMatch) {
      const playerWrapper = genericMatch.closest(
        '.html5-video-player, [data-uia="video-canvas"], .video-player, [class*="player"], [id*="player"], [class*="video"], [id*="video"]'
      );
      if ((playerWrapper && playerWrapper.querySelector('video')) || getAllMediaElements(false).length > 0) {
        knownSubtitleContainers.add(genericMatch);
        return genericMatch;
      }
    }

    if (allowGeoFallback && ALLOW_GEOMETRIC_FALLBACK && activePlayingVideo && !activePlayingVideo.paused && el.isConnected) {
      if (isNodeGeometricallyOverVideo(el)) {
        el.setAttribute('data-cleanweb-sub', '1');
        knownSubtitleContainers.add(el);
        return el;
      }
    }

    return null;
  }

  function hasSubtitleHint(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (typeof el.className === 'string' && SUBTITLE_HINT_RE.test(el.className)) return true;
    if (typeof el.id === 'string' && SUBTITLE_HINT_RE.test(el.id)) return true;
    if (el.getAttribute && el.getAttribute('data-cleanweb-sub') === '1') return true;
    return false;
  }

  function isSubtitleNode(node) {
    if (!node) return false;
    if (!activeSiteProfile) {
      const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
      if (!hasSubtitleHint(el) && !(activePlayingVideo && !activePlayingVideo.paused)) {
        // Check ancestor hint quickly before invoking 40-selector closest()
        let cur = el.parentElement;
        let depth = 0;
        let hinted = false;
        while (cur && cur !== document.body && depth < 4) {
          if (hasSubtitleHint(cur)) { hinted = true; break; }
          cur = cur.parentElement;
          depth++;
        }
        if (!hinted) return false;
      }
    }
    return getSubtitleCueContainer(node, false) !== null;
  }

  function getActiveVideo(node) {
    if (activePlayingVideo && activePlayingVideo.isConnected && !activePlayingVideo.ended) {
      attachVideoListeners(activePlayingVideo);
      return activePlayingVideo;
    }

    if (node && node.closest) {
      const container = node.closest(
        '.html5-video-player, [data-uia="video-canvas"], .atvwebplayersdk-overlays-container, .video-player, .vjs-tech, [class*="player"], [id*="player"]'
      );
      if (container) {
        const v = container.querySelector('video');
        if (v) {
          activePlayingVideo = v;
          attachVideoListeners(v);
          return v;
        }
      }
    }

    const videos = getAllMediaElements(false);
    const playing = videos.find(v => !v.paused && !v.ended && v.currentTime > 0)
      || videos.find(v => !v.paused && !v.ended)
      || videos[0]
      || null;
    if (playing) {
      activePlayingVideo = playing;
      attachVideoListeners(playing);
    }
    return playing;
  }

  function attachVideoListeners(video) {
    if (!video || video._cleanwebListenersAttached) return;
    video._cleanwebListenersAttached = true;

    video.addEventListener('ended', () => {
      clearScheduleTimer();
      clearTrackSubCueTimer();
      if (tier1Muted) setScheduleMuteState(video, false);
      unmuteVideoAudio(video);
    });
    video.addEventListener('pause', () => {
      clearScheduleTimer();
      clearTrackSubCueTimer();
      if (tier1Muted) setScheduleMuteState(video, false);
      unmuteVideoAudio(video);
    });
    video.addEventListener('waiting', () => {
      clearScheduleTimer();
      clearTrackSubCueTimer();
    });
    video.addEventListener('stalled', () => {
      clearScheduleTimer();
      clearTrackSubCueTimer();
    });
    video.addEventListener('playing', () => {
      if (hasActiveTier1Schedule()) syncTier1Schedule(video);
      else if (cfg.experimentalWordTiming && trackSubCueIntervals.length > 0) syncTrackSubCueSchedule(video);
    });
    video.addEventListener('seeked', () => {
      if (hasActiveTier1Schedule()) {
        syncTier1Schedule(video);
      } else if (cfg.experimentalWordTiming && trackSubCueIntervals.length > 0) {
        syncTrackSubCueSchedule(video);
      } else {
        unmuteVideoAudio(video);
      }
    });
    video.addEventListener('ratechange', () => {
      if (hasActiveTier1Schedule()) syncTier1Schedule(video);
      else if (cfg.experimentalWordTiming && trackSubCueIntervals.length > 0) syncTrackSubCueSchedule(video);
    });
    video.addEventListener('volumechange', () => {
      if (isActive && (domMuted || tier1Muted) && cfg.muteAudio && !video.muted) {
        video.muted = true;
      }
    });
  }

  function setBrowserTabMute(muted) {
    extApi.sendRuntimeMessage({ action: 'setTabMute', muted: Boolean(muted) });
  }

  function muteVideoAudio(video, isNewlyDetectedProfanity = false) {
    if (!isActive || !cfg.muteAudio) return;

    if (isNewlyDetectedProfanity || !domMuted) {
      lastProfanityMutedAt = Date.now();
    }

    if (unmuteTimer) {
      clearTimeout(unmuteTimer);
      unmuteTimer = null;
    }

    const mediaElements = getAllMediaElements(true);
    if (video && !mediaElements.includes(video)) {
      mediaElements.push(video);
    }

    if (!domMuted) {
      domMuted = true;
    }
    for (const m of mediaElements) {
      attachVideoListeners(m);
      if (m._cleanwebPreFilterMuted === undefined) {
        m._cleanwebPreFilterMuted = m.muted;
      }
      if (!m.muted) m.muted = true;
    }

    if (!IS_YOUTUBE) setBrowserTabMute(true);

    if (muteSafetyTimer) clearTimeout(muteSafetyTimer);
    muteSafetyTimer = setTimeout(() => {
      const globalState = inspectAndSanitizeAllSubtitles(null, true);
      if (!globalState.hasActiveProfanityOnScreen && !(video && video._cleanwebActiveTrackProfanity)) {
        unmuteVideoAudio(video);
      }
    }, 6000);
  }

  function unmuteVideoAudio(video) {
    if (unmuteTimer) {
      clearTimeout(unmuteTimer);
      unmuteTimer = null;
    }
    if (muteSafetyTimer) {
      clearTimeout(muteSafetyTimer);
      muteSafetyTimer = null;
    }

    if (domMuted) {
      const mediaElements = getAllMediaElements(true);
      if (video && !mediaElements.includes(video)) {
        mediaElements.push(video);
      }
      domMuted = false;
      if (!tier1Muted) {
        for (const m of mediaElements) {
          m.muted = Boolean(m._cleanwebPreFilterMuted);
          m._cleanwebPreFilterMuted = undefined;
        }
      }
      if (!IS_YOUTUBE) setBrowserTabMute(false);
    }
  }

  function scheduleUnmute(video, delayMs = 150) {
    if (!domMuted) return;
    if (unmuteTimer) clearTimeout(unmuteTimer);

    const effectiveDelayMs = Math.max(delayMs, MIN_MUTE_HOLD_MS);
    unmuteTimer = setTimeout(() => {
      const globalState = inspectAndSanitizeAllSubtitles(null);
      if (globalState.hasActiveProfanityOnScreen) return;
      unmuteVideoAudio(video);
    }, effectiveDelayMs);
  }

  const ZERO_WIDTH_MARKER = '\u200B';
  let lastActiveGlobalCueSignature = '';

  function isElementHidden(el) {
    let curr = el;
    while (curr && curr !== document.body && curr !== document.documentElement) {
      if (curr.style && (curr.style.display === 'none' || curr.style.visibility === 'hidden' || curr.style.opacity === '0')) {
        return true;
      }
      if (curr.hidden) return true;
      curr = curr.parentElement;
    }
    return false;
  }

  function getActiveSubtitleLang(video) {
    if (video && video.textTracks) {
      for (let i = 0; i < video.textTracks.length; i++) {
        const t = video.textTracks[i];
        if (t.mode === 'showing' && t.language) {
          return buildRuleContext(t.language);
        }
      }
    }
    return buildRuleContext();
  }

  function inspectAndSanitizeSubtitleContainer(container, subtitleCtx) {
    if (!container || !container.isConnected || isElementHidden(container)) {
      return {
        fullOriginalText: '',
        newlyAddedOrChangedNodes: 0,
        newlyFoundProfanityCount: 0,
        hasActiveProfanityOnScreen: false,
        hasAnyRealText: false
      };
    }

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);

    let fullOriginalText = '';
    let newlyAddedOrChangedNodes = 0;
    let newlyFoundProfanityCount = 0;
    let hasActiveProfanityOnScreen = false;
    let hasAnyRealText = false;

    let textNode = walker.nextNode();
    while (textNode) {
      const parentEl = textNode.parentElement;
      if (!parentEl || isElementHidden(parentEl)) {
        textNode = walker.nextNode();
        continue;
      }

      const currentVal = textNode.nodeValue || '';

      if (textNode._cleanwebSanitized && currentVal === textNode._cleanwebSanitizedVal) {
        const orig = textNode._cleanwebOrigVal || '';
        if (orig.trim()) {
          fullOriginalText += (fullOriginalText ? ' ' : '') + orig;
          hasAnyRealText = true;
        }
        if (textNode._cleanwebHadProfanity) hasActiveProfanityOnScreen = true;
      } else {
        const cleanInput = currentVal.replace(/\u200B/g, '');
        if (cleanInput.trim()) {
          hasAnyRealText = true;
          newlyAddedOrChangedNodes++;

          const prevCleaned = (textNode._cleanwebSanitizedVal || '').replace(/\u200B/g, '').trim();
          const wasPreviouslyProfaneSameNode =
            Boolean(textNode._cleanwebSanitized && textNode._cleanwebHadProfanity) &&
            prevCleaned.length >= 2 &&
            cleanInput.includes(prevCleaned);

          const { text: cleaned, count } = filterTextContent(
            cleanInput,
            cfg.filterMode,
            cfg.preserveFirst,
            cfg.censorChar,
            subtitleCtx
          );
          if (count > 0) {
            const replacement = cleaned.trim() ? cleaned : ZERO_WIDTH_MARKER;
            textNode._cleanwebSanitized = true;
            textNode._cleanwebOrigVal = cleanInput;
            textNode._cleanwebSanitizedVal = replacement;
            textNode._cleanwebHadProfanity = true;
            textNode.nodeValue = replacement;

            newlyFoundProfanityCount += count;
            hasActiveProfanityOnScreen = true;
            fullOriginalText += (fullOriginalText ? ' ' : '') + cleanInput;

            if (cfg.muteAudio && !(cfg.experimentalWordTiming && trackSubCueIntervals.length > 0)) {
              muteVideoAudio(getActiveVideo(container), true);
            }
          } else if (wasPreviouslyProfaneSameNode) {
            textNode._cleanwebSanitized = true;
            textNode._cleanwebSanitizedVal = currentVal;
            textNode._cleanwebHadProfanity = true;
            hasActiveProfanityOnScreen = true;
            fullOriginalText += (fullOriginalText ? ' ' : '') + (textNode._cleanwebOrigVal || cleanInput);
            if (cfg.muteAudio && !(cfg.experimentalWordTiming && trackSubCueIntervals.length > 0)) {
              muteVideoAudio(getActiveVideo(container), false);
            }
          } else {
            textNode._cleanwebSanitized = true;
            textNode._cleanwebOrigVal = cleanInput;
            textNode._cleanwebSanitizedVal = currentVal;
            textNode._cleanwebHadProfanity = false;
            fullOriginalText += (fullOriginalText ? ' ' : '') + cleanInput;
          }
        } else {
          textNode._cleanwebSanitized = false;
          textNode._cleanwebHadProfanity = false;
        }
      }

      textNode = walker.nextNode();
    }

    return {
      fullOriginalText,
      newlyAddedOrChangedNodes,
      newlyFoundProfanityCount,
      hasActiveProfanityOnScreen,
      hasAnyRealText
    };
  }

  function inspectAndSanitizeAllSubtitles(primaryContainer, forceFullQuery = false) {
    const rawList = [];
    for (const tracked of knownSubtitleContainers) {
      if (!tracked || !tracked.isConnected) {
        knownSubtitleContainers.delete(tracked);
      } else {
        rawList.push(tracked);
      }
    }
    if (primaryContainer && primaryContainer.isConnected && !rawList.includes(primaryContainer)) {
      knownSubtitleContainers.add(primaryContainer);
      rawList.push(primaryContainer);
    }

    if (forceFullQuery || (!primaryContainer && rawList.length === 0)) {
      const queried = document.querySelectorAll(ACTIVE_SUBTITLE_SELECTOR);
      for (let i = 0; i < queried.length; i++) {
        if (!rawList.includes(queried[i])) {
          rawList.push(queried[i]);
        }
      }
    }

    const rootContainers = rawList.filter(
      el => getSubtitleCueContainer(el, false) !== null && !rawList.some(other => other !== el && other.contains(el))
    );

    const video = getActiveVideo(primaryContainer || rootContainers[0]);
    const subtitleCtx = getActiveSubtitleLang(video);

    let fullOriginalText = '';
    let newlyAddedOrChangedNodes = 0;
    let newlyFoundProfanityCount = 0;
    let hasActiveProfanityOnScreen = false;
    let hasAnyRealText = false;

    for (const c of rootContainers) {
      const res = inspectAndSanitizeSubtitleContainer(c, subtitleCtx);
      if (res.fullOriginalText) fullOriginalText += (fullOriginalText ? ' ' : '') + res.fullOriginalText;
      newlyAddedOrChangedNodes += res.newlyAddedOrChangedNodes;
      newlyFoundProfanityCount += res.newlyFoundProfanityCount;
      if (res.hasActiveProfanityOnScreen) hasActiveProfanityOnScreen = true;
      if (res.hasAnyRealText) hasAnyRealText = true;
    }

    return {
      fullOriginalText,
      newlyAddedOrChangedNodes,
      newlyFoundProfanityCount,
      hasActiveProfanityOnScreen,
      hasAnyRealText
    };
  }

  function handleSubtitleNodeSync(node) {
    if (!isActive || hasActiveTier1Schedule()) return;

    const container = node && node.isConnected ? getSubtitleCueContainer(node, false) : null;
    const video = getActiveVideo(container || node);

    const {
      fullOriginalText,
      newlyAddedOrChangedNodes,
      newlyFoundProfanityCount,
      hasActiveProfanityOnScreen,
      hasAnyRealText
    } = inspectAndSanitizeAllSubtitles(container);

    if (!hasAnyRealText) {
      lastActiveGlobalCueSignature = '';
      if (!(video && video._cleanwebActiveTrackProfanity) && domMuted) {
        scheduleUnmute(video, cfg.unmuteDelay);
      }
      return;
    }

    const normalizedCueText = cleanCueText(fullOriginalText);
    const isSameCueReRender = (lastActiveGlobalCueSignature === normalizedCueText);
    lastActiveGlobalCueSignature = normalizedCueText;

    if (newlyFoundProfanityCount > 0 || hasActiveProfanityOnScreen) {
      if (newlyFoundProfanityCount > 0 && !isSameCueReRender) {
        pageBlockedCount += newlyFoundProfanityCount;
        reportBlockedCount(newlyFoundProfanityCount);
      }
      if (cfg.muteAudio && !(cfg.experimentalWordTiming && trackSubCueIntervals.length > 0)) {
        muteVideoAudio(video, newlyFoundProfanityCount > 0);
      }
      return;
    }

    if (newlyAddedOrChangedNodes === 0) return;

    if (!(video && video._cleanwebActiveTrackProfanity) && domMuted) {
      const elapsedSinceMute = Date.now() - lastProfanityMutedAt;
      if (elapsedSinceMute < MIN_MUTE_HOLD_MS) {
        scheduleUnmute(video, MIN_MUTE_HOLD_MS - elapsedSinceMute);
      } else {
        unmuteVideoAudio(video);
      }
    }
  }

  function isElementInProtectedContext(parent) {
    if (!parent) return true;
    if (SKIPPED_TAGS.has(parent.tagName) || parent.isContentEditable) return true;
    if (hasCodeEditorOnPage() && parent.closest && parent.closest(CODE_CONTAINER_SELECTOR)) return true;
    return false;
  }

  function processTextNode(node) {
    if (!isActive || !node || node.nodeType !== Node.TEXT_NODE) return;

    const originalText = node.nodeValue;
    if (!originalText || originalText.length < 2) return;
    if (node._cleanwebSanitizedVal === originalText) return;

    const parent = node.parentElement;
    if (isElementInProtectedContext(parent)) return;

    if (isSubtitleNode(node)) {
      if (!hasActiveTier1Schedule()) handleSubtitleNodeSync(node);
      return;
    }

    if (!cfg.filterPageText) return;
    if (!originalText.trim()) return;

    const { text: newText, count } = filterTextContent(
      originalText,
      cfg.filterMode,
      cfg.preserveFirst,
      cfg.censorChar,
      buildRuleContext()
    );

    if (count > 0 && newText !== originalText) {
      const replacement = newText.trim() ? newText : ZERO_WIDTH_MARKER;
      node._cleanwebSanitizedVal = replacement;
      node._cleanwebSanitized = true;
      node._cleanwebOrigVal = originalText;
      node._cleanwebHadProfanity = true;
      node.nodeValue = replacement;
      pageBlockedCount += count;
      reportBlockedCount(count);

      if (cfg.muteAudio && ALLOW_GEOMETRIC_FALLBACK && !parent.closest(NON_SUBTITLE_UI_SELECTORS)) {
        const inPlayerContainer = parent.closest(
          '.html5-video-player, [data-uia="video-canvas"], .video-player, [class*="player"], [id*="player"]'
        );
        const inFullscreen = Boolean(document.fullscreenElement && document.fullscreenElement.contains(parent));
        if (
          (inPlayerContainer && inPlayerContainer.querySelector('video')) ||
          inFullscreen ||
          isNodeGeometricallyOverVideo(parent)
        ) {
          parent.setAttribute('data-cleanweb-sub', '1');
          knownSubtitleContainers.add(parent);
          handleSubtitleNodeSync(parent);
        }
      }
    } else {
      node._cleanwebSanitizedVal = originalText;
    }
  }

  function createTextWalker(root) {
    const checkCode = hasCodeEditorOnPage();
    const whatToShow = (NodeFilter.SHOW_ELEMENT || 1) | (NodeFilter.SHOW_TEXT || 4);
    return document.createTreeWalker(
      root,
      whatToShow,
      {
        acceptNode: (node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (SKIPPED_TAGS.has(node.tagName) || node.isContentEditable) {
              return NodeFilter.FILTER_REJECT;
            }
            if (checkCode && node.matches && node.matches(CODE_CONTAINER_SELECTOR)) {
              return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_SKIP;
          }
          if (node.nodeType === Node.TEXT_NODE) {
            const val = node.nodeValue;
            if (!val || val.length < 2) return NodeFilter.FILTER_SKIP;
            return NodeFilter.FILTER_ACCEPT;
          }
          return NodeFilter.FILTER_SKIP;
        }
      }
    );
  }

  function clearIdleQueue() {
    pendingQueue = [];
    queueHead = 0;
    pendingSet.clear();
    activeWalker = null;
  }

  function flushPendingWork(deadline) {
    idleScheduled = false;
    if (!isActive) {
      clearIdleQueue();
      return;
    }

    const start = performance.now();
    const hasBudget = () => {
      if (deadline && typeof deadline.timeRemaining === 'function') {
        return deadline.timeRemaining() > 1.2 && (performance.now() - start) < FRAME_BUDGET_MS * 2;
      }
      return (performance.now() - start) < FRAME_BUDGET_MS;
    };

    while (hasBudget()) {
      if (activeWalker) {
        const nextText = activeWalker.nextNode();
        if (nextText) {
          if (nextText.isConnected) processTextNode(nextText);
          continue;
        }
        activeWalker = null;
      }

      if (queueHead >= pendingQueue.length) {
        pendingQueue = [];
        queueHead = 0;
        break;
      }

      const node = pendingQueue[queueHead++];
      pendingSet.delete(node);
      if (queueHead > 128 && queueHead * 2 >= pendingQueue.length) {
        pendingQueue = pendingQueue.slice(queueHead);
        queueHead = 0;
      }

      if (!node || !node.isConnected) continue;

      if (node.nodeType === Node.TEXT_NODE) {
        processTextNode(node);
      } else if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
        if (node.tagName && SKIPPED_TAGS.has(node.tagName)) continue;
        if (node.isContentEditable) continue;
        if (hasCodeEditorOnPage() && node.matches && node.matches(CODE_CONTAINER_SELECTOR)) continue;
        activeWalker = createTextWalker(node);
      }
    }

    if (activeWalker || queueHead < pendingQueue.length) {
      scheduleIdleFlush();
    }
  }

  function scheduleIdleFlush() {
    if (idleScheduled || !isActive) return;
    idleScheduled = true;
    if (window.requestIdleCallback) {
      window.requestIdleCallback(flushPendingWork, { timeout: 120 });
    } else {
      setTimeout(() => flushPendingWork(null), 16);
    }
  }

  function scheduleBatchScan(node) {
    if (!isActive || !node || !cfg.filterPageText) return;
    if (node.nodeType === Node.ELEMENT_NODE && (SKIPPED_TAGS.has(node.tagName) || node.isContentEditable)) {
      return;
    }
    if (pendingSet.has(node)) return;
    pendingSet.add(node);
    pendingQueue.push(node);
    scheduleIdleFlush();
  }

  function hookSingleTextTrack(v, track) {
    if (!track || track._cleanwebTrackHooked) return;
    if (track.kind && track.kind !== 'subtitles' && track.kind !== 'captions') return;
    track._cleanwebTrackHooked = true;

    track.addEventListener('cuechange', () => {
      if (!isActive || !cfg.muteAudio || hasActiveTier1Schedule()) return;
      if (!v.paused && !v.ended) activePlayingVideo = v;
      const activeCues = track.activeCues;
      if (!activeCues || activeCues.length === 0) {
        v._cleanwebActiveTrackProfanity = false;
        clearTrackSubCueSchedule(v);
        const globalState = inspectAndSanitizeAllSubtitles(null);
        if (!globalState.hasActiveProfanityOnScreen && domMuted) {
          scheduleUnmute(v, cfg.unmuteDelay);
        }
        return;
      }

      const trackCtx = buildRuleContext(track.language);
      let hasProfanity = false;
      let newlySanitizedCue = false;
      let allHaveTimedSpans = Boolean(cfg.experimentalWordTiming && TimedText && typeof TimedText.estimateWordSpansInCue === 'function');
      const collectedWordSpans = [];

      for (let j = 0; j < activeCues.length; j++) {
        const cue = activeCues[j];
        const currentCueText = cue.text || '';
        const canEstimateCue = Boolean(
          TimedText &&
          typeof TimedText.estimateWordSpansInCue === 'function' &&
          typeof cue.startTime === 'number' &&
          typeof cue.endTime === 'number' &&
          Number.isFinite(cue.startTime) &&
          Number.isFinite(cue.endTime) &&
          cue.endTime > cue.startTime
        );

        if (cue._cleanwebHadProfanity && currentCueText === cue._cleanwebCleanedText) {
          hasProfanity = true;
          if (allHaveTimedSpans) {
            if ((!Array.isArray(cue._cleanwebWordSpans) || cue._cleanwebWordSpans.length === 0) && canEstimateCue && cue._cleanwebOrigText) {
              const matches = findProfanityMatches(cue._cleanwebOrigText, trackCtx);
              cue._cleanwebWordSpans = TimedText.estimateWordSpansInCue(
                cue._cleanwebOrigText,
                cue.startTime * 1000,
                cue.endTime * 1000,
                matches,
                trackCtx.pageLang
              );
            }
            if (Array.isArray(cue._cleanwebWordSpans) && cue._cleanwebWordSpans.length > 0) {
              for (let s = 0; s < cue._cleanwebWordSpans.length; s++) collectedWordSpans.push(cue._cleanwebWordSpans[s]);
            } else {
              allHaveTimedSpans = false;
            }
          }
          continue;
        }

        const { count, text: cleanedText } = filterTextContent(
          currentCueText,
          cfg.filterMode,
          cfg.preserveFirst,
          cfg.censorChar,
          trackCtx
        );
        if (count > 0) {
          hasProfanity = true;
          newlySanitizedCue = true;
          cue._cleanwebOrigText = currentCueText;
          cue._cleanwebHadProfanity = true;
          cue._cleanwebCleanedText = cleanedText;
          if (canEstimateCue) {
            const matches = findProfanityMatches(currentCueText, trackCtx);
            const spans = TimedText.estimateWordSpansInCue(
              currentCueText,
              cue.startTime * 1000,
              cue.endTime * 1000,
              matches,
              trackCtx.pageLang
            );
            cue._cleanwebWordSpans = spans;
            if (allHaveTimedSpans) {
              if (spans.length > 0) {
                for (let s = 0; s < spans.length; s++) collectedWordSpans.push(spans[s]);
              } else {
                allHaveTimedSpans = false;
              }
            }
          } else {
            cue._cleanwebWordSpans = null;
            allHaveTimedSpans = false;
          }
          try { cue.text = cleanedText; } catch (e) {}
        } else {
          cue._cleanwebOrigText = currentCueText;
          cue._cleanwebHadProfanity = false;
          cue._cleanwebWordSpans = null;
        }
      }

      v._cleanwebActiveTrackProfanity = hasProfanity;

      if (hasProfanity) {
        if (allHaveTimedSpans && collectedWordSpans.length > 0) {
          // Experimental sub-cue word-time muting: schedule ONLY around the estimated cussword
          if (domMuted) unmuteVideoAudio(v);
          trackSubCueWordSpans = collectedWordSpans;
          trackSubCueIntervals = TimedText.applyExperimentalBuffers(collectedWordSpans, cfg.expBeforeMs, cfg.expAfterMs);
          syncTrackSubCueSchedule(v);
        } else {
          clearTrackSubCueSchedule(v);
          muteVideoAudio(v, newlySanitizedCue);
        }
      } else {
        clearTrackSubCueSchedule(v);
        const globalState = inspectAndSanitizeAllSubtitles(null);
        if (!globalState.hasActiveProfanityOnScreen && domMuted) {
          const elapsedSinceMute = Date.now() - lastProfanityMutedAt;
          if (elapsedSinceMute < MIN_MUTE_HOLD_MS) {
            scheduleUnmute(v, MIN_MUTE_HOLD_MS - elapsedSinceMute);
          } else {
            unmuteVideoAudio(v);
          }
        }
      }
    });
  }

  function hookSingleVideoTracks(v) {
    if (!v) return;
    attachVideoListeners(v);
    if (!v.textTracks) return;
    const tracks = v.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      hookSingleTextTrack(v, tracks[i]);
    }
    if (!v._cleanwebTracksHooked) {
      v._cleanwebTracksHooked = true;
      if (tracks.addEventListener) {
        tracks.addEventListener('addtrack', (e) => {
          if (e && e.track) hookSingleTextTrack(v, e.track);
        });
      }
    }
  }

  function hookVideoTextTracks() {
    const videos = getAllMediaElements(false);
    for (let i = 0; i < videos.length; i++) {
      hookSingleVideoTracks(videos[i]);
    }
  }

  function isInsideYouTubePlayer(node) {
    if (!IS_YOUTUBE || !node) return false;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    return Boolean(el && el.closest && el.closest('.html5-video-player'));
  }

  function isInsidePlayerChrome(node) {
    if (!node) return false;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    return Boolean(el && el.closest && el.closest(PLAYER_CHROME_UI_SELECTORS));
  }

  function startObserver() {
    if (observer || !isActive) return;
    const target = document.body || document.documentElement;
    if (!target) return;

    observer = new MutationObserver((mutations) => {
      if (!isActive) return;
      const tier1Active = hasActiveTier1Schedule();
      let subtitleMutationSeen = false;

      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        const mTarget = m.target;

        if (mTarget.nodeType === Node.ELEMENT_NODE && SKIPPED_TAGS.has(mTarget.tagName)) {
          continue;
        }

        // YouTube Turbo: skip ALL player mutations at 0 cost when Tier 1 network filter is active
        if (tier1Active && isInsideYouTubePlayer(mTarget)) {
          continue;
        }

        // Skip player chrome controls (scrubbers, time tooltips, menus) before subtitle/batch scan
        if (isInsidePlayerChrome(mTarget)) {
          continue;
        }

        if (!tier1Active && isSubtitleNode(mTarget)) {
          handleSubtitleNodeSync(mTarget);
          subtitleMutationSeen = true;
          continue;
        }

        if (m.type === 'childList') {
          for (let j = 0; j < m.addedNodes.length; j++) {
            const added = m.addedNodes[j];
            if (added.nodeType === Node.ELEMENT_NODE && SKIPPED_TAGS.has(added.tagName)) {
              if (added.tagName === 'VIDEO') hookSingleVideoTracks(added);
              continue;
            }
            if (tier1Active && isInsideYouTubePlayer(added)) continue;
            if (isInsidePlayerChrome(added)) continue;

            if (!tier1Active && isSubtitleNode(added)) {
              handleSubtitleNodeSync(added);
              subtitleMutationSeen = true;
            } else {
              if (!tier1Active && added.nodeType === Node.ELEMENT_NODE && added.querySelector) {
                const hasVideoDescendant = Boolean(added.getElementsByTagName && added.getElementsByTagName('video').length > 0);
                const allowYoutubeSubtreeProbe = (
                  !IS_YOUTUBE ||
                  isInsideYouTubePlayer(added) ||
                  isInsideYouTubePlayer(mTarget) ||
                  hasSubtitleHint(added) ||
                  hasVideoDescendant
                );
                const shouldProbeSubtree = allowYoutubeSubtreeProbe && Boolean(
                  activeSiteProfile ||
                  hasSubtitleHint(added) ||
                  (activePlayingVideo && !activePlayingVideo.paused && (added.childElementCount || 0) <= 40)
                );
                if (shouldProbeSubtree) {
                  const subChild = added.querySelector(ACTIVE_SUBTITLE_SELECTOR);
                  if (subChild) {
                    handleSubtitleNodeSync(subChild);
                    subtitleMutationSeen = true;
                  }
                }
                if (hasVideoDescendant) {
                  hookVideoTextTracks();
                }
              }
              scheduleBatchScan(added);
            }
          }

          if (!tier1Active && m.removedNodes && m.removedNodes.length > 0 && domMuted && !subtitleMutationSeen) {
            for (let j = 0; j < m.removedNodes.length; j++) {
              const removed = m.removedNodes[j];
              if (removed.nodeType === Node.ELEMENT_NODE && knownSubtitleContainers.has(removed)) {
                knownSubtitleContainers.delete(removed);
                handleSubtitleNodeSync(null);
                break;
              }
              if (
                removed.nodeType === Node.ELEMENT_NODE &&
                ((removed.matches && removed.matches(ACTIVE_SUBTITLE_SELECTOR)) ||
                  (hasSubtitleHint(removed) && removed.querySelector && removed.querySelector(ACTIVE_SUBTITLE_SELECTOR)))
              ) {
                handleSubtitleNodeSync(null);
                break;
              }
            }
          }
        } else if (m.type === 'characterData') {
          if (!tier1Active && isSubtitleNode(mTarget)) {
            handleSubtitleNodeSync(mTarget);
          } else {
            scheduleBatchScan(mTarget);
          }
        }
      }
    });

    observer.observe(target, {
      childList: true,
      subtree: true,
      characterData: true
    });

    if (document.documentElement && !langObserver) {
      langObserver = new MutationObserver(refreshPageLang);
      langObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (langObserver) {
      langObserver.disconnect();
      langObserver = null;
    }
  }

  // Centralized blocked-count reporter (background.js serializes writes)
  let pendingBadgeIncrement = 0;
  let badgeFlushTimer = null;

  function flushPendingBadgeIncrement() {
    if (badgeFlushTimer) {
      clearTimeout(badgeFlushTimer);
      badgeFlushTimer = null;
    }
    const toAdd = pendingBadgeIncrement;
    pendingBadgeIncrement = 0;
    if (toAdd > 0) {
      extApi.sendRuntimeMessage({ action: 'incrementBlockedCount', delta: toAdd });
    }
  }

  function reportBlockedCount(count = 1) {
    if (!count || count <= 0) return;
    pendingBadgeIncrement += count;
    if (badgeFlushTimer) return;
    badgeFlushTimer = setTimeout(flushPendingBadgeIncrement, 500);
  }

  window.addEventListener('pagehide', flushPendingBadgeIncrement);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingBadgeIncrement();
  });

  // =========================================================================
  // LIFECYCLE: ACTIVATE / DEACTIVATE
  // =========================================================================

  function activate() {
    if (isActive) return;
    isActive = true;
    bindMediaAndNavEvents();

    const runScan = () => {
      if (!isActive) return;
      refreshPageLang();
      scheduleBatchScan(document.body || document.documentElement);
      hookVideoTextTracks();
      startObserver();
      if (IS_YOUTUBE) requestCachedScheduleForCurrentVideo();
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', runScan, { once: true });
    } else {
      runScan();
    }
  }

  function deactivate() {
    if (!isActive) return;
    isActive = false;
    stopObserver();
    clearIdleQueue();
    clearScheduleTimer();
    const video = getActiveVideo(null);
    clearTrackSubCueSchedule(video);
    if (tier1Muted) setScheduleMuteState(video, false);
    if (domMuted) unmuteVideoAudio(video);
  }

  function syncActivationState() {
    if (isActiveOnPage()) {
      activate();
    } else {
      deactivate();
    }
  }

  async function init() {
    try {
      const raw = await extApi.storageGet([
        'enabled', 'filterMode', 'preserveFirst', 'censorChar',
        'filterPageText', 'filterLanguages', 'customBlockedWords', 'customAllowedWords',
        'muteAudio', 'unmuteDelay', 'experimentalWordTiming', 'expBeforeMs', 'expAfterMs',
        'whitelistedDomains'
      ]);
      cfg = normalizeSettings(raw);
    } finally {
      settingsLoaded = true;
      resolveSettingsReady();
    }
    syncActivationState();

    extApi.onStorageChanged((changes, area) => {
      if (area !== 'local' || !changes) return;

      const patch = Object.assign({}, cfg);
      for (const key of Object.keys(changes)) {
        if (Object.prototype.hasOwnProperty.call(patch, key)) {
          patch[key] = changes[key].newValue;
        }
      }
      const prevDelay = cfg.unmuteDelay;
      const prevMute = cfg.muteAudio;
      const prevExp = cfg.experimentalWordTiming;
      const prevBefore = cfg.expBeforeMs;
      const prevAfter = cfg.expAfterMs;
      const prevFilterPageText = cfg.filterPageText;
      cfg = normalizeSettings(patch);

      syncActivationState();

      if (!isActive) return;

      if (!prevFilterPageText && cfg.filterPageText) {
        scheduleBatchScan(document.body || document.documentElement);
      }

      if (prevMute !== cfg.muteAudio) {
        const v = getActiveVideo(null);
        if (!cfg.muteAudio) {
          clearScheduleTimer();
          clearTrackSubCueTimer();
          if (tier1Muted) setScheduleMuteState(v, false);
          unmuteVideoAudio(v);
        } else if (hasActiveTier1Schedule()) {
          syncTier1Schedule(v);
        } else if (cfg.experimentalWordTiming && trackSubCueIntervals.length > 0) {
          syncTrackSubCueSchedule(v);
        }
      }

      const timingChanged = (
        prevDelay !== cfg.unmuteDelay ||
        prevExp !== cfg.experimentalWordTiming ||
        prevBefore !== cfg.expBeforeMs ||
        prevAfter !== cfg.expAfterMs
      );
      if (timingChanged) {
        if (hasActiveTier1Schedule()) {
          rebuildEffectiveIntervals();
          syncTier1Schedule(getActiveVideo(null));
        } else if (trackSubCueWordSpans.length > 0 && TimedText) {
          if (cfg.experimentalWordTiming) {
            trackSubCueIntervals = TimedText.applyExperimentalBuffers(trackSubCueWordSpans, cfg.expBeforeMs, cfg.expAfterMs);
            syncTrackSubCueSchedule(getActiveVideo(null));
          } else {
            clearTrackSubCueSchedule(getActiveVideo(null));
          }
        }
      }
    });
  }

  extApi.onRuntimeMessage((request) => {
    if (!request || typeof request.action !== 'string') return undefined;

    if (request.action === 'cleanwebTimedTextSchedule' && request.schedule) {
      applyIncomingSchedule(request.schedule);
      return { ok: true };
    }

    if (request.action === 'getPageStats') {
      return {
        count: pageBlockedCount,
        hostname: currentHostname,
        isExcluded: isPageOrAncestorExcluded(),
        isEnabled: cfg.enabled,
        turboActive: hasActiveTier1Schedule()
      };
    }

    if (request.action === 'reloadSettings') {
      window.location.reload();
      return { ok: true };
    }

    return undefined;
  });

  init();
})();

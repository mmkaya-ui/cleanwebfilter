// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb - Shared Pure TimedText Parser & Word/Cue Mute Scheduler (UMD)
 *
 * Supports YouTube `json3`, `srv3` XML (`<p><s>`), classic XML (`<text>`), and `WebVTT`.
 * Zero browser/DOM dependencies; runs identically in Gecko background, Chromium content script, and Node.
 */

(function (root) {
  'use strict';

  const Shared = (typeof CleanWebShared !== 'undefined')
    ? CleanWebShared
    : (typeof require === 'function' ? require('./shared.js') : null);

  const Rules = (typeof findProfanityMatches === 'function')
    ? {
        findProfanityMatches,
        censorMatchedString,
        substituteMatchedString: (typeof substituteMatchedString === 'function') ? substituteMatchedString : null,
        resolveSubstituteOp: (typeof resolveSubstituteOp === 'function') ? resolveSubstituteOp : null,
        resolveCleanModeOp: (typeof resolveCleanModeOp === 'function') ? resolveCleanModeOp : null,
        expandRemovalSpan: (typeof expandRemovalSpan === 'function') ? expandRemovalSpan : null,
        filterTextContent
      }
    : (typeof require === 'function' ? require('./rules.js') : null);

  const { parseUnmuteDelay, parseExpBufferMs, mergeIntervals } = Shared;

  const PRE_PAD_WORD_MS = 140;
  const PRE_PAD_LINE_MS = 80;
  const VOWEL_CLUSTER_RE = /[aeiouyäöüıİ]+/giu;
  const CUE_TOKEN_RE = /\[\s*_+\s*\]|[\p{L}\p{N}'’-]+|[.!?…\n—]+|[,;:]+| {2,}| +|[^\s\p{L}\p{N}'’-]+/gu;

  // Language-specific unstressed function-word sets for stress/syllable-timed pacing
  const EN_FUNC_WORDS = new Set([
    'the', 'a', 'an', 'of', 'to', 'in', 'is', 'it', 'at', 'on', 'for', 'and', 'or', 'as',
    'by', 'be', 'my', 'we', 'he', 'do', 'so', 'no', 'up', 'if', 'me', 'us', 'am', 'are',
    'was', 'had', 'has', 'his', 'her', 'its', 'our', 'can', 'did', 'not'
  ]);
  const DE_FUNC_WORDS = new Set([
    'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'und', 'in', 'im', 'am', 'an',
    'zu', 'zur', 'zum', 'es', 'er', 'sie', 'wir', 'ihr', 'ist', 'bin', 'war', 'mit', 'von',
    'auf', 'für', 'bei', 'aus', 'als', 'wie', 'ob', 'so', 'da', 'ja', 'wo'
  ]);
  const TR_FUNC_WORDS = new Set([
    've', 'de', 'da', 'ki', 'mi', 'mı', 'mu', 'mü', 'bir', 'bu', 'şu', 'o', 'ne', 'ya',
    'en', 'ile', 'için', 'ama', 'gibi', 'çok'
  ]);

  function resolveLangProfile(lang) {
    if (!lang || typeof lang !== 'string') return 'neutral';
    const base = lang.trim().toLowerCase().split(/[-_]/)[0];
    if (base === 'tr' || base === 'de' || base === 'en') return base;
    return 'neutral';
  }

  function buildRuleContext(lang, opts) {
    const ctx = {};
    if (lang && typeof lang === 'string') ctx.pageLang = lang.toLowerCase();
    if (opts && opts.filterLanguages) ctx.filterLanguages = opts.filterLanguages;
    if (opts && Array.isArray(opts.customBlockedWords) && opts.customBlockedWords.length > 0) {
      ctx.customBlockedWords = opts.customBlockedWords;
    }
    if (opts && Array.isArray(opts.customAllowedWords) && opts.customAllowedWords.length > 0) {
      ctx.customAllowedWords = opts.customAllowedWords;
    }
    return Object.keys(ctx).length > 0 ? ctx : null;
  }

  function computeTokenSpeechWeight(token, langProfile = 'neutral') {
    if (!token) return 0;
    if (/^\[\s*_+\s*\]$/.test(token)) {
      return 1.6 + 0.55 * 5 + 1.1; // Spoken placeholder (~5 chars, 1 syllable)
    }
    if (/^[\p{L}\p{N}'’-]+$/u.test(token)) {
      const stripped = token.replace(/['’-]/g, '') || token;
      const lower = stripped.toLowerCase();
      const charCount = stripped.length;
      const vowelMatches = stripped.match(VOWEL_CLUSTER_RE);
      let syllables = Math.max(1, vowelMatches ? vowelMatches.length : 1);

      if (langProfile === 'en') {
        // Silent trailing -e (e.g. make, time, where) does not add a spoken syllable
        let effChars = charCount;
        if (lower.length >= 4 && /[^aeiouy]e$/.test(lower) && !/[^aeiouy]le$/.test(lower)) {
          effChars -= 1;
          if (syllables > 1) syllables -= 1;
        }
        // Multi-letter English digraphs/silent clusters pronounce shorter than raw letter count
        const reduced = lower
          .replace(/ough/g, 'oo')
          .replace(/igh/g, 'i')
          .replace(/(?:^kn|^wr|ph|th|sh|ch|wh|ck|ng|qu|ee|oo|ea|ai|oa)/g, 'x');
        effChars = Math.max(1, Math.min(effChars, reduced.length));
        let w = 1.5 + 0.52 * effChars + 1.15 * syllables;
        if (EN_FUNC_WORDS.has(lower)) w *= 0.64;
        return w;
      }

      if (langProfile === 'de') {
        // German single-phoneme clusters (sch, ch, ck, tz, pf, ie, ei, eu, äu) & geminate consonants
        const reduced = lower
          .replace(/sch/g, 'x')
          .replace(/(?:ch|ck|tz|pf|ie|ei|eu|äu|qu|ng)/g, 'x')
          .replace(/([bcdfghjklmnpqrstvwxz])\1/g, '$1');
        const effChars = Math.max(1, reduced.length);
        let w = 1.55 + 0.50 * effChars + 1.15 * syllables;
        if (DE_FUNC_WORDS.has(lower)) w *= 0.72;
        return w;
      }

      if (langProfile === 'tr') {
        // Turkish is syllable-timed & phonemic; soft-g (ğ) lengthens the preceding vowel
        const softGCount = (lower.match(/ğ/g) || []).length;
        const effChars = Math.max(1, charCount - softGCount);
        let w = 1.0 + 0.36 * effChars + 1.65 * syllables + 0.35 * softGCount;
        if (TR_FUNC_WORDS.has(lower)) w *= 0.76;
        return w;
      }

      // Neutral default: base articulation onset + character length + syllable complexity
      return 1.6 + 0.55 * charCount + 1.1 * syllables;
    }
    if (/[.!?…\n—]/.test(token)) return 5.0;
    if (/[,;:]/.test(token)) return 2.8;
    if (/^ {2,}$/.test(token)) return 1.2;
    if (/^ +$/.test(token)) return 0.35;
    return 0.4;
  }

  /**
   * Estimates spoken [startMs, endMs] windows for each profanity match inside a timed cue
   * `[cueStartMs, cueEndMs]` using word count, language-aware phonetic char length,
   * syllable count, function-word compression, and punctuation/newline pauses.
   *
   * Returns raw unpadded spoken spans `[[estStartMs, estEndMs], ...]`.
   */
  function estimateWordSpansInCue(fullText, cueStartMs, cueEndMs, matches, lang) {
    if (
      !fullText ||
      !Array.isArray(matches) ||
      matches.length === 0 ||
      !Number.isFinite(cueStartMs) ||
      !Number.isFinite(cueEndMs) ||
      cueEndMs <= cueStartMs
    ) {
      return [];
    }

    const langProfile = resolveLangProfile(lang);
    const durationMs = cueEndMs - cueStartMs;
    const tokens = [];
    CUE_TOKEN_RE.lastIndex = 0;
    let tm;
    while ((tm = CUE_TOKEN_RE.exec(fullText)) !== null) {
      const raw = tm[0];
      tokens.push({
        raw,
        start: tm.index,
        end: tm.index + raw.length,
        weight: computeTokenSpeechWeight(raw, langProfile)
      });
    }

    // Trailing punctuation at the very end of a cue is reading-tail linger, not a mid-cue sentence pause
    let lastWordIdx = -1;
    for (let i = tokens.length - 1; i >= 0; i--) {
      if (/^[\p{L}\p{N}'’-]+$|^\[\s*_+\s*\]$/u.test(tokens[i].raw)) {
        lastWordIdx = i;
        break;
      }
    }
    if (lastWordIdx >= 0) {
      for (let i = lastWordIdx + 1; i < tokens.length; i++) {
        if (/[.!?…\n—,:;]/.test(tokens[i].raw)) {
          tokens[i].weight = 1.0;
        }
      }
    }

    let totalWeight = 0;
    for (let i = 0; i < tokens.length; i++) totalWeight += tokens[i].weight;

    if (totalWeight <= 0 || tokens.length === 0) {
      return [[Math.max(0, Math.round(cueStartMs)), Math.round(cueEndMs)]];
    }

    const spans = [];
    for (let mIdx = 0; mIdx < matches.length; mIdx++) {
      const m = matches[mIdx];
      if (!m || !Number.isFinite(m.startIndex) || !Number.isFinite(m.endIndex)) continue;

      let weightBefore = 0;
      let weightMatch = 0;

      for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
        const tk = tokens[tIdx];
        const tkLen = Math.max(1, tk.end - tk.start);
        if (tk.end <= m.startIndex) {
          weightBefore += tk.weight;
        } else if (tk.start >= m.endIndex) {
          break;
        } else {
          const preChars = Math.max(0, m.startIndex - tk.start);
          const ovStart = Math.max(tk.start, m.startIndex);
          const ovEnd = Math.min(tk.end, m.endIndex);
          const ovChars = Math.max(0, ovEnd - ovStart);
          weightBefore += tk.weight * (preChars / tkLen);
          weightMatch += tk.weight * (ovChars / tkLen);
        }
      }

      if (weightMatch <= 0) {
        weightMatch = Math.min(totalWeight, 3.0);
      }

      let estStartMs = cueStartMs + durationMs * (weightBefore / totalWeight);
      let estEndMs = cueStartMs + durationMs * ((weightBefore + weightMatch) / totalWeight);

      if (estEndMs - estStartMs < 160) {
        const pad = (160 - (estEndMs - estStartMs)) / 2;
        estStartMs = Math.max(cueStartMs, estStartMs - pad);
        estEndMs = Math.min(cueEndMs, estEndMs + pad);
      }
      estStartMs = Math.max(0, Math.min(cueEndMs, Math.round(estStartMs)));
      estEndMs = Math.max(estStartMs + 60, Math.min(Math.round(cueEndMs), Math.round(estEndMs)));
      spans.push([estStartMs, estEndMs]);
    }

    return spans;
  }

  /**
   * Applies user-configured experimental `beforeMs` and `afterMs` buffers around raw
   * estimated/exact word spans `[estStartMs, estEndMs]`:
   * - Mute begins `beforeMs` BEFORE `estStartMs`
   * - Mute continues `afterMs` AFTER `estEndMs`
   */
  function applyExperimentalBuffers(wordTimeSpans, beforeMs, afterMs) {
    if (!Array.isArray(wordTimeSpans) || wordTimeSpans.length === 0) return [];
    const before = parseExpBufferMs(beforeMs, 250);
    const after = parseExpBufferMs(afterMs, 250);
    const padded = wordTimeSpans.map(([s, e]) => [Math.max(0, Math.round(s - before)), Math.round(e + after)]);
    return mergeIntervals(padded, 120);
  }

  function resolveEffectiveIntervals(schedule, settings) {
    if (!schedule) return [];
    const cfg = settings || {};
    if (
      cfg.experimentalWordTiming &&
      Array.isArray(schedule.wordTimeSpans) &&
      schedule.wordTimeSpans.length > 0
    ) {
      return applyExperimentalBuffers(schedule.wordTimeSpans, cfg.expBeforeMs, cfg.expAfterMs);
    }
    if (Array.isArray(schedule.baseIntervals)) {
      return applyUnmuteDelayToIntervals(schedule.baseIntervals, cfg.unmuteDelay);
    }
    return Array.isArray(schedule.intervals) ? schedule.intervals : [];
  }

  function decodeXmlEntities(str) {
    return str
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
        const cp = parseInt(hex, 16);
        return (cp >= 0 && cp <= 0x10FFFF) ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#(\d+);/g, (_, num) => {
        const cp = parseInt(num, 10);
        return (cp >= 0 && cp <= 0x10FFFF) ? String.fromCodePoint(cp) : '';
      });
  }

  function encodeXmlEntities(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function applyUnmuteDelayToIntervals(baseIntervals, unmuteDelay) {
    const delay = parseUnmuteDelay(unmuteDelay);
    if (!baseIntervals || baseIntervals.length === 0) return [];
    const padded = baseIntervals.map(([s, e]) => [s, e + delay]);
    return mergeIntervals(padded);
  }

  /**
   * Unified segmented-cue processor shared by `json3`, `srv3` XML (`<s>`), and `WebVTT` (`<c>`).
   *
   * Each entry in `segments` has `{ text: string, offsetMs: number, hasOffset: boolean }`.
   * Returns `{ modified, texts, baseIntervals, blockedCount, wordLevel }`.
   * `baseIntervals` exclude `unmuteDelay` so callers can apply/update `unmuteDelay` dynamically.
   */
  function processSegmentedCue(segments, baseStartMs, durationMs, ctx, options) {
    const mode = (options && options.filterMode) || 'remove';
    const preserveFirst = Boolean(options && options.preserveFirst);
    const censorChar = (options && options.censorChar) || '*';

    let fullLine = '';
    const ranges = [];
    let hasOffsets = false;

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const text = typeof seg.text === 'string' ? seg.text : '';
      const startChar = fullLine.length;
      fullLine += text;
      const endChar = fullLine.length;
      const offsetMs = (typeof seg.offsetMs === 'number' && Number.isFinite(seg.offsetMs) && seg.offsetMs > 0)
        ? seg.offsetMs
        : 0;
      if (seg.hasOffset && offsetMs > 0) hasOffsets = true;
      ranges.push({ idx: i, startChar, endChar, offsetMs });
    }

    if (!fullLine.trim()) {
      return { modified: false, texts: null, baseIntervals: [], wordTimeSpans: [], blockedCount: 0, wordLevel: false };
    }

    const matches = Rules.findProfanityMatches(fullLine, ctx);
    if (matches.length === 0) {
      return { modified: false, texts: null, baseIntervals: [], wordTimeSpans: [], blockedCount: 0, wordLevel: false };
    }

    const eventEndMs = baseStartMs + durationMs;
    const baseIntervals = [];
    const wordTimeSpans = [];
    const cueLang = ctx && ctx.pageLang ? ctx.pageLang : '';
    const estimatedSpans = (hasOffsets && ranges.length > 1)
      ? null
      : estimateWordSpansInCue(fullLine, baseStartMs, eventEndMs, matches, cueLang);

    // 1. Compute base mute intervals (standard mode) + raw spoken word spans (experimental mode)
    for (let mIdx = 0; mIdx < matches.length; mIdx++) {
      const m = matches[mIdx];
      if (hasOffsets && ranges.length > 1) {
        let firstSeg = ranges[0];
        let lastSeg = ranges[ranges.length - 1];
        for (let r = 0; r < ranges.length; r++) {
          if (ranges[r].endChar > m.startIndex) {
            firstSeg = ranges[r];
            break;
          }
        }
        for (let r = ranges.length - 1; r >= 0; r--) {
          if (ranges[r].startChar < m.endIndex) {
            lastSeg = ranges[r];
            break;
          }
        }

        const wordStartMs = baseStartMs + firstSeg.offsetMs;
        let wordEndMs = eventEndMs;
        for (let nextR = lastSeg.idx + 1; nextR < ranges.length; nextR++) {
          if (ranges[nextR].offsetMs > lastSeg.offsetMs) {
            wordEndMs = baseStartMs + ranges[nextR].offsetMs;
            break;
          }
        }
        const maxWordDur = Math.max(520, m.word.length * 95);
        if (wordEndMs - wordStartMs > maxWordDur) {
          wordEndMs = Math.min(eventEndMs, wordStartMs + maxWordDur);
        }
        if (wordEndMs - wordStartMs < 320) {
          wordEndMs = wordStartMs + 320;
        }
        baseIntervals.push([Math.max(0, wordStartMs - PRE_PAD_WORD_MS), wordEndMs]);
        wordTimeSpans.push([Math.max(0, Math.round(wordStartMs)), Math.round(wordEndMs)]);
      } else {
        baseIntervals.push([Math.max(0, baseStartMs - PRE_PAD_LINE_MS), eventEndMs]);
        if (estimatedSpans && estimatedSpans[mIdx]) {
          wordTimeSpans.push(estimatedSpans[mIdx]);
        }
      }
    }

    // 2. Build replacement ops (expanding contextual pre/post words in remove mode) and apply right-to-left
    const texts = segments.map(s => (typeof s.text === 'string' ? s.text : ''));
    const touched = new Array(texts.length).fill(false);
    let needsSeamCleanup = (mode === 'remove');

    const ops = [];
    for (let mIdx = 0; mIdx < matches.length; mIdx++) {
      const m = matches[mIdx];
      if (mode === 'remove') {
        const cleanOp = (Rules.resolveCleanModeOp)
          ? Rules.resolveCleanModeOp(fullLine, m.startIndex, m.endIndex, m.word, ctx)
          : (Rules.expandRemovalSpan
              ? { ...Rules.expandRemovalSpan(fullLine, m.startIndex, m.endIndex, m.word), replacement: '' }
              : { startIndex: m.startIndex, endIndex: m.endIndex, replacement: '' });
        ops.push({
          startIndex: cleanOp.startIndex,
          endIndex: cleanOp.endIndex,
          mode: cleanOp.replacement === '' ? 'remove' : 'substitute',
          repWhole: cleanOp.replacement
        });
      } else if (mode === 'substitute' && (Rules.resolveSubstituteOp || Rules.substituteMatchedString)) {
        const subOp = Rules.resolveSubstituteOp
          ? Rules.resolveSubstituteOp(fullLine, m.startIndex, m.endIndex, m.word, ctx)
          : { startIndex: m.startIndex, endIndex: m.endIndex, replacement: Rules.substituteMatchedString(m.word, fullLine, m.startIndex, m.endIndex, ctx) };
        if (subOp.replacement === '') needsSeamCleanup = true;
        ops.push({ startIndex: subOp.startIndex, endIndex: subOp.endIndex, mode: subOp.replacement === '' ? 'remove' : 'substitute', repWhole: subOp.replacement });
      } else {
        const censoredWhole = Rules.censorMatchedString(m.word, mode, preserveFirst, censorChar);
        ops.push({ startIndex: m.startIndex, endIndex: m.endIndex, mode: 'censor', repWhole: censoredWhole });
      }
    }

    // Merge overlapping spans (possible after contextual remove expansion)
    ops.sort((a, b) => a.startIndex - b.startIndex || b.endIndex - a.endIndex);
    const mergedOps = [ops[0]];
    for (let i = 1; i < ops.length; i++) {
      const cur = ops[i];
      const prev = mergedOps[mergedOps.length - 1];
      if (cur.startIndex <= prev.endIndex) {
        if (cur.endIndex > prev.endIndex) prev.endIndex = cur.endIndex;
        if (!prev.repWhole && cur.repWhole) {
          prev.repWhole = cur.repWhole;
          prev.mode = cur.mode;
        }
      } else {
        mergedOps.push(cur);
      }
    }

    for (let oIdx = mergedOps.length - 1; oIdx >= 0; oIdx--) {
      const op = mergedOps[oIdx];
      let cursor = 0;
      let placedSub = false;

      for (let r = 0; r < ranges.length; r++) {
        const sr = ranges[r];
        if (sr.endChar <= op.startIndex || sr.startChar >= op.endIndex) continue;

        const localStart = Math.max(op.startIndex, sr.startChar) - sr.startChar;
        const localEnd = Math.min(op.endIndex, sr.endChar) - sr.startChar;
        const sliceLen = localEnd - localStart;

        let rep = '';
        if (op.mode === 'substitute') {
          if (!placedSub) {
            rep = op.repWhole;
            placedSub = true;
          }
        } else if (op.mode === 'censor') {
          let cutEnd = Math.min(op.repWhole.length, cursor + sliceLen);
          if (cutEnd > cursor && cutEnd < op.repWhole.length) {
            const prevCode = op.repWhole.charCodeAt(cutEnd - 1);
            const nextCode = op.repWhole.charCodeAt(cutEnd);
            if (prevCode >= 0xD800 && prevCode <= 0xDBFF && nextCode >= 0xDC00 && nextCode <= 0xDFFF) {
              cutEnd++;
            }
          }
          rep = op.repWhole.slice(cursor, cutEnd);
          cursor = cutEnd;
        }

        const cur = texts[sr.idx];
        let next = cur.slice(0, localStart) + rep + cur.slice(localEnd);
        if (op.mode === 'remove') {
          next = next.replace(/  +/g, ' ');
          touched[sr.idx] = true;
        }
        texts[sr.idx] = next;
      }
    }

    // 3. In remove mode (or when a filler like amk is dropped), collapse stray seam spaces across emptied/adjacent segments
    if (needsSeamCleanup) {
      for (let i = 0; i < texts.length; i++) {
        if (texts[i] === ' ') {
          let prevText = '';
          for (let p = i - 1; p >= 0; p--) {
            if (texts[p]) { prevText = texts[p]; break; }
          }
          let nextText = '';
          for (let q = i + 1; q < texts.length; q++) {
            if (texts[q]) { nextText = texts[q]; break; }
          }
          if (
            prevText.endsWith(' ') ||
            nextText.startsWith(' ') ||
            !prevText ||
            !nextText
          ) {
            texts[i] = '';
          }
        }
      }

      for (let i = 0; i < texts.length; i++) {
        if (!touched[i]) continue;
        let prevIdx = -1;
        for (let p = i - 1; p >= 0; p--) {
          if (texts[p] !== '') { prevIdx = p; break; }
        }
        let nextIdx = -1;
        for (let q = i + 1; q < texts.length; q++) {
          if (texts[q] !== '') { nextIdx = q; break; }
        }

        if (prevIdx !== -1 && nextIdx !== -1) {
          if (texts[i] === '' && texts[prevIdx].endsWith(' ') && texts[nextIdx].startsWith(' ')) {
            texts[nextIdx] = texts[nextIdx].slice(1);
          }
        } else if (prevIdx === -1 && nextIdx !== -1) {
          if (texts[i] === '' && texts[nextIdx].startsWith(' ')) {
            texts[nextIdx] = texts[nextIdx].slice(1);
          }
        } else if (prevIdx !== -1 && nextIdx === -1) {
          if (texts[i] === '' && texts[prevIdx].endsWith(' ')) {
            texts[prevIdx] = texts[prevIdx].slice(0, -1);
          }
        }
      }
      // If the entire segmented cue was reduced to bare punctuation/spaces, clear cleanly
      if (/^[\s.!?,;:-]+$/.test(texts.join(''))) {
        for (let i = 0; i < texts.length; i++) texts[i] = '';
      }
    }

    return {
      modified: true,
      texts,
      baseIntervals,
      wordTimeSpans,
      blockedCount: matches.length,
      wordLevel: hasOffsets && ranges.length > 1
    };
  }

  /**
   * YouTube `json3` payload processor.
   */
  function processJson3Payload(rawText, lang, options) {
    let data;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      return { valid: false, modifiedText: rawText, baseIntervals: [], wordTimeSpans: [], intervals: [], blockedCount: 0, wordLevel: false };
    }
    if (!data || !Array.isArray(data.events)) {
      return { valid: false, modifiedText: rawText, baseIntervals: [], wordTimeSpans: [], intervals: [], blockedCount: 0, wordLevel: false };
    }

    const opts = options || {};
    const ctx = buildRuleContext(lang, opts);
    const allBase = [];
    const allWordSpans = [];
    let blockedCount = 0;
    let wordLevel = false;
    let modifiedAny = false;

    const events = data.events;
    for (let eIdx = 0; eIdx < events.length; eIdx++) {
      const ev = events[eIdx];
      if (!ev || !Array.isArray(ev.segs) || ev.segs.length === 0) continue;

      const tStartMs = typeof ev.tStartMs === 'number' ? ev.tStartMs : 0;
      let dDurationMs = typeof ev.dDurationMs === 'number' ? ev.dDurationMs : 0;
      if (dDurationMs <= 0) {
        let nextStartMs = 0;
        for (let nIdx = eIdx + 1; nIdx < events.length; nIdx++) {
          const nextEv = events[nIdx];
          if (
            nextEv &&
            Array.isArray(nextEv.segs) &&
            nextEv.segs.length > 0 &&
            typeof nextEv.tStartMs === 'number' &&
            nextEv.tStartMs > tStartMs
          ) {
            nextStartMs = nextEv.tStartMs;
            break;
          }
        }
        if (nextStartMs > tStartMs) {
          dDurationMs = Math.min(5000, nextStartMs - tStartMs);
        } else {
          dDurationMs = 2500;
        }
      }

      const segsInput = ev.segs.map(s => ({
        text: typeof s.utf8 === 'string' ? s.utf8 : '',
        offsetMs: typeof s.tOffsetMs === 'number' ? s.tOffsetMs : 0,
        hasOffset: typeof s.tOffsetMs === 'number'
      }));

      const res = processSegmentedCue(segsInput, tStartMs, dDurationMs, ctx, opts);
      if (!res.modified) continue;

      modifiedAny = true;
      blockedCount += res.blockedCount;
      if (res.wordLevel) wordLevel = true;
      for (let k = 0; k < res.baseIntervals.length; k++) allBase.push(res.baseIntervals[k]);
      for (let k = 0; k < res.wordTimeSpans.length; k++) allWordSpans.push(res.wordTimeSpans[k]);

      for (let sIdx = 0; sIdx < ev.segs.length; sIdx++) {
        if (typeof ev.segs[sIdx].utf8 === 'string') {
          ev.segs[sIdx].utf8 = res.texts[sIdx];
        }
      }
    }

    const baseIntervals = mergeIntervals(allBase, 60);
    const wordTimeSpans = mergeIntervals(allWordSpans, 0);
    return {
      valid: true,
      modifiedText: modifiedAny ? JSON.stringify(data) : rawText,
      baseIntervals,
      wordTimeSpans,
      intervals: resolveEffectiveIntervals({ baseIntervals, wordTimeSpans }, opts),
      blockedCount,
      wordLevel
    };
  }

  /**
   * YouTube XML (`fmt=srv3` `<p><s>` with word-level `t` offsets AND classic `<text>`).
   */
  function processXmlPayload(rawText, lang, options) {
    const opts = options || {};
    const mode = opts.filterMode || 'remove';
    const preserveFirst = Boolean(opts.preserveFirst);
    const censorChar = opts.censorChar || '*';
    const ctx = buildRuleContext(lang, opts);

    const allBase = [];
    const allWordSpans = [];
    let blockedCount = 0;
    let wordLevel = false;
    let modified = rawText;

    // 1. Classic <text start="12.3" dur="2.4">...</text> (safely ignoring self-closing <text .../>)
    modified = modified.replace(/<text\b([^>]*?)(?:(?<!\/)>([\s\S]*?)<\/text>|\/>)/gi, (full, attrs, inner) => {
      if (inner === undefined) return full;
      const decoded = decodeXmlEntities(inner);
      const matches = Rules.findProfanityMatches(decoded, ctx);
      if (matches.length === 0) return full;
      const res = Rules.filterTextContent(decoded, mode, preserveFirst, censorChar, ctx);
      if (res.count <= 0) return full;

      blockedCount += res.count;
      const startM = attrs.match(/\bstart="([^"]+)"/i);
      const durM = attrs.match(/\bdur="([^"]+)"/i);
      if (startM) {
        const sMs = parseFloat(startM[1]) * 1000;
        const dMs = durM ? parseFloat(durM[1]) * 1000 : 2500;
        if (Number.isFinite(sMs)) {
          const validDur = Number.isFinite(dMs) && dMs > 0 ? dMs : 2500;
          allBase.push([Math.max(0, sMs - PRE_PAD_LINE_MS), sMs + validDur]);
          const est = estimateWordSpansInCue(decoded, sMs, sMs + validDur, matches, lang);
          for (let k = 0; k < est.length; k++) allWordSpans.push(est[k]);
        }
      }
      return `<text${attrs}>${encodeXmlEntities(res.text)}</text>`;
    });

    // 2. srv3 <p t="12300" d="2400"><s t="400">...</s>...</p> (handles self-closing <p/>, <s/> & missing d clamping)
    const pRegex = /<p\b([^>]*?)(?:(?<!\/)>([\s\S]*?)<\/p>|\/>)/gi;
    const pMatches = [];
    let pm;
    while ((pm = pRegex.exec(modified)) !== null) {
      const attrs = pm[1];
      const tM = attrs.match(/\bt="(\d+)"/i);
      const dM = attrs.match(/\bd="(\d+)"/i);
      pMatches.push({
        index: pm.index,
        length: pm[0].length,
        full: pm[0],
        attrs,
        inner: pm[2],
        tM,
        sMs: tM ? parseInt(tM[1], 10) : 0,
        rawD: dM ? parseInt(dM[1], 10) : 0
      });
    }

    if (pMatches.length > 0) {
      let out = '';
      let cursor = 0;

      for (let i = 0; i < pMatches.length; i++) {
        const item = pMatches[i];
        out += modified.slice(cursor, item.index);
        cursor = item.index + item.length;

        if (item.inner === undefined) {
          out += item.full;
          continue;
        }

        let dMs = item.rawD;
        if (dMs <= 0) {
          const nextItem = pMatches[i + 1];
          if (nextItem && nextItem.tM && nextItem.sMs > item.sMs) {
            dMs = Math.min(5000, nextItem.sMs - item.sMs);
          } else {
            dMs = 2500;
          }
        }

        const sTagRegex = /<s\b([^>]*?)(?:(?<!\/)>([\s\S]*?)<\/s>|\/>)/gi;
        const tokens = [];
        let lastIdx = 0;
        let sMatch;
        let hasSegs = false;

        while ((sMatch = sTagRegex.exec(item.inner)) !== null) {
          if (sMatch.index > lastIdx) {
            tokens.push({ type: 'raw', raw: item.inner.slice(lastIdx, sMatch.index) });
          }
          if (sMatch[2] === undefined) {
            tokens.push({ type: 'raw', raw: sMatch[0] });
          } else {
            hasSegs = true;
            const sAttrs = sMatch[1];
            const sOffM = sAttrs.match(/\bt="(\d+)"/i);
            tokens.push({
              type: 'seg',
              attrs: sAttrs,
              text: decodeXmlEntities(sMatch[2]),
              offsetMs: sOffM ? parseInt(sOffM[1], 10) : 0,
              hasOffset: Boolean(sOffM)
            });
          }
          lastIdx = sMatch.index + sMatch[0].length;
        }

        if (hasSegs) {
          if (lastIdx < item.inner.length) {
            tokens.push({ type: 'raw', raw: item.inner.slice(lastIdx) });
          }
          const segTokens = tokens.filter(tk => tk.type === 'seg');
          const res = processSegmentedCue(segTokens, item.sMs, dMs, ctx, opts);
          if (!res.modified) {
            out += item.full;
            continue;
          }

          blockedCount += res.blockedCount;
          if (res.wordLevel) wordLevel = true;
          if (item.tM) {
            for (let k = 0; k < res.baseIntervals.length; k++) allBase.push(res.baseIntervals[k]);
            for (let k = 0; k < res.wordTimeSpans.length; k++) allWordSpans.push(res.wordTimeSpans[k]);
          }

          let segCursor = 0;
          const rebuilt = tokens.map(tk => {
            if (tk.type === 'raw') return tk.raw;
            const cleaned = encodeXmlEntities(res.texts[segCursor++]);
            return `<s${tk.attrs}>${cleaned}</s>`;
          }).join('');
          out += `<p${item.attrs}>${rebuilt}</p>`;
        } else {
          const decoded = decodeXmlEntities(item.inner);
          const matches = Rules.findProfanityMatches(decoded, ctx);
          if (matches.length === 0) {
            out += item.full;
            continue;
          }
          const res = Rules.filterTextContent(decoded, mode, preserveFirst, censorChar, ctx);
          if (res.count <= 0) {
            out += item.full;
            continue;
          }

          blockedCount += res.count;
          if (item.tM) {
            allBase.push([Math.max(0, item.sMs - PRE_PAD_LINE_MS), item.sMs + dMs]);
            const est = estimateWordSpansInCue(decoded, item.sMs, item.sMs + dMs, matches, lang);
            for (let k = 0; k < est.length; k++) allWordSpans.push(est[k]);
          }
          out += `<p${item.attrs}>${encodeXmlEntities(res.text)}</p>`;
        }
      }

      out += modified.slice(cursor);
      modified = out;
    }

    const baseIntervals = mergeIntervals(allBase, 60);
    const wordTimeSpans = mergeIntervals(allWordSpans, 0);
    return {
      modifiedText: modified,
      baseIntervals,
      wordTimeSpans,
      intervals: resolveEffectiveIntervals({ baseIntervals, wordTimeSpans }, opts),
      blockedCount,
      wordLevel
    };
  }

  function parseVttTimestamp(ts) {
    if (!ts) return NaN;
    const parts = ts.trim().replace(',', '.').split(':');
    if (parts.length === 3) {
      return (parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60 + parseFloat(parts[2])) * 1000;
    }
    if (parts.length === 2) {
      return (parseInt(parts[0], 10) * 60 + parseFloat(parts[1])) * 1000;
    }
    return NaN;
  }

  /**
   * WebVTT payload processor:
   * Preserves inline cue tags (`<c>`, `<i>`, `<b>`, `<00:01:02.300>`), catches multi-line/multi-tag
   * profanity, skips NOTE/STYLE/REGION/WEBVTT header blocks, and extracts word-level mute intervals.
   */
  function processVttPayload(rawText, lang, options) {
    const opts = options || {};
    const ctx = buildRuleContext(lang, opts);

    const allBase = [];
    const allWordSpans = [];
    let blockedCount = 0;
    let wordLevel = false;
    const blocks = rawText.split(/\r?\n[ \t]*\r?\n/);

    const inlineTokenRegex = /<(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3})>|(<[^>]+>)/g;

    for (let i = 0; i < blocks.length; i++) {
      const lines = blocks[i].split(/\r?\n/);
      const firstNonEmpty = lines.find(l => l.trim().length > 0);
      if (!firstNonEmpty) continue;
      if (/^(?:WEBVTT(?:\s|$)|NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/i.test(firstNonEmpty.trim())) {
        continue;
      }

      let timeIdx = -1;
      for (let j = 0; j < lines.length; j++) {
        if (lines[j].includes('-->')) {
          timeIdx = j;
          break;
        }
      }
      if (timeIdx === -1 || timeIdx + 1 >= lines.length) continue;

      const timeParts = lines[timeIdx].split('-->');
      const sMs = parseVttTimestamp(timeParts[0]);
      const eMs = parseVttTimestamp((timeParts[1] || '').trim().split(/\s+/)[0]);
      const hasValidTiming = Number.isFinite(sMs) && Number.isFinite(eMs) && eMs > sMs;

      const body = lines.slice(timeIdx + 1).join('\n');
      const tokens = [];
      let lastIdx = 0;
      let currentOffsetMs = 0;
      let hasCurrentOffset = false;
      let m;

      inlineTokenRegex.lastIndex = 0;
      while ((m = inlineTokenRegex.exec(body)) !== null) {
        if (m.index > lastIdx) {
          tokens.push({
            type: 'text',
            text: body.slice(lastIdx, m.index),
            offsetMs: currentOffsetMs,
            hasOffset: hasCurrentOffset
          });
        }
        if (m[1]) {
          const tsMs = parseVttTimestamp(m[1]);
          if (hasValidTiming && Number.isFinite(tsMs) && tsMs >= sMs) {
            currentOffsetMs = tsMs - sMs;
            hasCurrentOffset = true;
          }
          tokens.push({ type: 'tag', raw: m[0] });
        } else {
          tokens.push({ type: 'tag', raw: m[2] });
        }
        lastIdx = m.index + m[0].length;
      }

      if (lastIdx < body.length) {
        tokens.push({
          type: 'text',
          text: body.slice(lastIdx),
          offsetMs: currentOffsetMs,
          hasOffset: hasCurrentOffset
        });
      }

      const textTokens = tokens.filter(tk => tk.type === 'text');
      if (textTokens.length === 0) continue;

      const res = processSegmentedCue(
        textTokens,
        hasValidTiming ? sMs : 0,
        hasValidTiming ? (eMs - sMs) : 2500,
        ctx,
        opts
      );

      if (!res.modified) continue;

      blockedCount += res.blockedCount;
      if (res.wordLevel) wordLevel = true;
      if (hasValidTiming) {
        for (let k = 0; k < res.baseIntervals.length; k++) allBase.push(res.baseIntervals[k]);
        for (let k = 0; k < res.wordTimeSpans.length; k++) allWordSpans.push(res.wordTimeSpans[k]);
      }

      let tCursor = 0;
      const rebuiltBody = tokens.map(tk => (tk.type === 'tag' ? tk.raw : res.texts[tCursor++])).join('');
      blocks[i] = lines.slice(0, timeIdx + 1).join('\n') + '\n' + rebuiltBody;
    }

    const baseIntervals = mergeIntervals(allBase, 60);
    const wordTimeSpans = mergeIntervals(allWordSpans, 0);
    return {
      modifiedText: blockedCount > 0 ? blocks.join('\n\n') : rawText,
      baseIntervals,
      wordTimeSpans,
      intervals: resolveEffectiveIntervals({ baseIntervals, wordTimeSpans }, opts),
      blockedCount,
      wordLevel
    };
  }

  function processTimedTextPayload(rawText, urlStr, options) {
    let lang = '';
    let fmt = '';
    try {
      const u = new URL(urlStr);
      lang = u.searchParams.get('tlang') || u.searchParams.get('lang') || '';
      fmt = (u.searchParams.get('fmt') || '').toLowerCase();
    } catch (e) {}

    const trimmed = (typeof rawText === 'string') ? rawText.trimStart() : '';
    if (!trimmed) {
      return {
        format: 'unknown',
        lang,
        modifiedText: rawText,
        baseIntervals: [],
        wordTimeSpans: [],
        intervals: [],
        blockedCount: 0,
        wordLevel: false
      };
    }
    if (fmt === 'json3' || trimmed.startsWith('{')) {
      const res = processJson3Payload(rawText, lang, options);
      if (res.valid === false) {
        return {
          format: 'unknown',
          lang,
          modifiedText: rawText,
          baseIntervals: [],
          wordTimeSpans: [],
          intervals: [],
          blockedCount: 0,
          wordLevel: false
        };
      }
      return { format: 'json3', lang, ...res };
    }
    if (fmt === 'vtt' || trimmed.startsWith('WEBVTT')) {
      return { format: 'vtt', lang, ...processVttPayload(rawText, lang, options) };
    }
    if (trimmed.startsWith('<')) {
      return { format: 'xml', lang, ...processXmlPayload(rawText, lang, options) };
    }
    return {
      format: 'unknown',
      lang,
      modifiedText: rawText,
      baseIntervals: [],
      wordTimeSpans: [],
      intervals: [],
      blockedCount: 0,
      wordLevel: false
    };
  }

  const api = {
    decodeXmlEntities,
    encodeXmlEntities,
    resolveLangProfile,
    estimateWordSpansInCue,
    applyExperimentalBuffers,
    resolveEffectiveIntervals,
    processSegmentedCue,
    processJson3Payload,
    processXmlPayload,
    processVttPayload,
    processTimedTextPayload,
    applyUnmuteDelayToIntervals
  };

  if (root) {
    root.CleanWebTimedText = api;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

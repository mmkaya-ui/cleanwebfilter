// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_DIR = path.resolve(__dirname, '..');
const CHROME_DIR = path.resolve(EXT_DIR, '..', 'profanity-filter-extension');
const require = createRequire(import.meta.url);

const Shared = require(path.join(EXT_DIR, 'shared.js'));
const Rules = require(path.join(EXT_DIR, 'rules.js'));

function loadTimedTextModule() {
  const ttPath = path.join(EXT_DIR, 'timedtext.js');
  assert.ok(fs.existsSync(ttPath), 'timedtext.js must exist in cleanweb-firefox/');
  return require(ttPath);
}

function runOptionalTimedText(sandbox, dir = EXT_DIR) {
  const ttPath = path.join(dir, 'timedtext.js');
  if (fs.existsSync(ttPath)) {
    vm.runInContext(fs.readFileSync(ttPath, 'utf8'), sandbox);
  }
}

// =========================================================================
// 1. SHARED UTILITIES & STRICT FIREFOX/CHROME ADAPTER TESTS
// =========================================================================

test('shared.js: parseUnmuteDelay preserves 0 and clamps boundaries', () => {
  assert.equal(Shared.parseUnmuteDelay(0), 0);
  assert.equal(Shared.parseUnmuteDelay('0'), 0);
  assert.equal(Shared.parseUnmuteDelay(25), 25);
  assert.equal(Shared.parseUnmuteDelay(400), 400);
  assert.equal(Shared.parseUnmuteDelay(999), 400);
  assert.equal(Shared.parseUnmuteDelay(-50), 0);
  assert.equal(Shared.parseUnmuteDelay(undefined), 150);
  assert.equal(Shared.parseUnmuteDelay(null), 150);
  assert.equal(Shared.parseUnmuteDelay(''), 150);
  assert.equal(Shared.parseUnmuteDelay('not-a-number'), 150);
  assert.equal(Shared.parseUnmuteDelay(NaN), 150);
});

test('shared.js: normalizeDomain extracts valid hostnames and rejects garbage', () => {
  assert.equal(Shared.normalizeDomain('https://www.GitHub.com/user/repo?a=1#h'), 'www.github.com');
  assert.equal(Shared.normalizeDomain('*.Example.COM/'), 'example.com');
  assert.equal(Shared.normalizeDomain('example.com:8080/path'), 'example.com');
  assert.equal(Shared.normalizeDomain('  sub.domain.co.uk. '), 'sub.domain.co.uk');
  assert.equal(Shared.normalizeDomain('localhost'), 'localhost');

  assert.equal(Shared.normalizeDomain(''), '');
  assert.equal(Shared.normalizeDomain('   '), '');
  assert.equal(Shared.normalizeDomain('not a domain'), '');
  assert.equal(Shared.normalizeDomain('singleword'), '');
  assert.equal(Shared.normalizeDomain('bad..domain.com'), '');
  assert.equal(Shared.normalizeDomain('-bad.com'), '');
  assert.equal(Shared.normalizeDomain('http://'), '');
});

test('shared.js: domain exclusion & subdomain matching without suffix collision', () => {
  assert.equal(Shared.isDomainExcluded('claude.ai', []), true);
  assert.equal(Shared.isDomainExcluded('app.chatgpt.com', []), true);
  assert.equal(Shared.isDomainExcluded('www.youtube.com', ['youtube.com']), true);
  assert.equal(Shared.isDomainExcluded('notyoutube.com', ['youtube.com']), false);
  assert.equal(Shared.findMatchingWhitelistEntry('m.youtube.com', ['github.com', 'youtube.com']), 'youtube.com');
  assert.equal(Shared.findMatchingWhitelistEntry('notyoutube.com', ['youtube.com']), null);
});

test('shared.js: normalizeSettings validates enums and deduplicates whitelist', () => {
  const s = Shared.normalizeSettings({
    enabled: false,
    filterMode: 'bogus',
    censorChar: 'X',
    unmuteDelay: 0,
    whitelistedDomains: ['https://GitHub.com/foo', 'github.com', 'invalid domain', 'YouTube.com']
  });
  assert.equal(s.enabled, false);
  assert.equal(s.filterMode, 'substitute');
  assert.equal(s.censorChar, '*');
  assert.equal(s.unmuteDelay, 0);
  assert.deepEqual(s.whitelistedDomains, ['github.com', 'youtube.com']);
});

test('shared.js: mergeIntervals merges overlaps & gaps cleanly', () => {
  assert.deepEqual(Shared.mergeIntervals([]), []);
  assert.deepEqual(
    Shared.mergeIntervals([[500, 900], [-20, 200], [1000, 1400], [2000, 2300]], 180),
    [[0, 200], [500, 1400], [2000, 2300]]
  );
});

test('shared.js: extApi strictly obeys Firefox Promise-only browser.* contract (throws if callback passed)', async () => {
  const store = { enabled: true, unmuteDelay: 0 };
  let runtimeListener = null;

  function assertNoCallback(args, maxLen, name) {
    if (args.length > maxLen) {
      throw new TypeError(`browser.${name}: Expected at most ${maxLen} arguments, got ${args.length}`);
    }
    for (const a of args) {
      if (typeof a === 'function') {
        throw new TypeError(`browser.${name}: Callback argument is illegal in Firefox browser.*`);
      }
    }
  }

  const strictFirefoxBrowser = {
    runtime: {
      id: 'cleanweb-v3@mmkaya.github.io',
      getURL: (p) => `moz-extension://test/${p}`,
      sendMessage(...args) {
        assertNoCallback(args, 2, 'runtime.sendMessage');
        return Promise.resolve({ ok: true, echo: args[0] });
      },
      openOptionsPage(...args) {
        assertNoCallback(args, 0, 'runtime.openOptionsPage');
        return Promise.resolve();
      },
      onMessage: {
        addListener(fn) { runtimeListener = fn; }
      }
    },
    storage: {
      local: {
        get(...args) {
          assertNoCallback(args, 1, 'storage.local.get');
          return Promise.resolve({ ...store });
        },
        set(...args) {
          assertNoCallback(args, 1, 'storage.local.set');
          Object.assign(store, args[0]);
          return Promise.resolve();
        }
      },
      onChanged: { addListener() {} }
    },
    tabs: {
      query(...args) {
        assertNoCallback(args, 1, 'tabs.query');
        return Promise.resolve([{ id: 7, url: 'https://www.youtube.com/watch?v=abc123' }]);
      },
      sendMessage(...args) {
        assertNoCallback(args, 2, 'tabs.sendMessage');
        return Promise.resolve({ count: 3, turboActive: true });
      },
      update(...args) {
        assertNoCallback(args, 2, 'tabs.update');
        return Promise.resolve({ id: args[0], mutedInfo: { muted: args[1].muted } });
      },
      reload(...args) {
        assertNoCallback(args, 2, 'tabs.reload');
        return Promise.resolve();
      },
      create(...args) {
        assertNoCallback(args, 1, 'tabs.create');
        return Promise.resolve({ id: 8 });
      }
    }
  };

  const api = Shared.createExtApi({ browser: strictFirefoxBrowser });
  assert.equal(api.usesNativeBrowser, true);
  assert.equal('isFirefox' in api, false);

  const got = await api.storageGet(['enabled', 'unmuteDelay']);
  assert.equal(got.unmuteDelay, 0);

  await api.storageSet({ filterMode: 'censor' });
  assert.equal(store.filterMode, 'censor');

  const tab = await api.queryActiveTab();
  assert.equal(tab.id, 7);

  const tabRes = await api.sendTabMessage(7, { action: 'getPageStats' });
  assert.equal(tabRes.turboActive, true);

  const rtRes = await api.sendRuntimeMessage({ action: 'ping' });
  assert.equal(rtRes.ok, true);

  assert.equal(await api.updateTabMute(7, true), true);
  await api.reloadTab(7);
  await api.openOptionsPage();
  await api.openTab('https://example.com');
  assert.equal(api.getRuntimeUrl('options.html'), 'moz-extension://test/options.html');

  api.onRuntimeMessage((req) => (req.action === 'hello' ? { hi: 1 } : undefined));
  const retPromise = runtimeListener({ action: 'hello' }, {});
  assert.equal(typeof retPromise.then, 'function');
  assert.deepEqual(await retPromise, { hi: 1 });
  assert.equal(runtimeListener({ action: 'unknown' }, {}), false);
});

test('shared.js: extApi supports Chrome callback-only runtime cleanly', async () => {
  const store = { enabled: true };
  let runtimeListener = null;

  const chromeOnly = {
    runtime: {
      lastError: null,
      getURL: (p) => `chrome-extension://test/${p}`,
      sendMessage(msg, cb) { setTimeout(() => cb({ pong: msg.action }), 1); },
      onMessage: { addListener(fn) { runtimeListener = fn; } }
    },
    storage: {
      local: {
        get(keys, cb) { setTimeout(() => cb({ ...store }), 1); },
        set(items, cb) { Object.assign(store, items); setTimeout(() => cb(), 1); }
      },
      onChanged: { addListener() {} }
    },
    tabs: {
      query(q, cb) { setTimeout(() => cb([{ id: 42, url: 'https://example.com' }]), 1); },
      sendMessage(id, msg, cb) { setTimeout(() => cb({ count: 5 }), 1); },
      update(id, props, cb) { setTimeout(() => cb({ id }), 1); },
      reload(id, cb) { setTimeout(() => cb(), 1); },
      create(props, cb) { setTimeout(() => cb({ id: 43 }), 1); }
    }
  };

  const api = Shared.createExtApi({ chrome: chromeOnly });
  assert.equal(api.usesNativeBrowser, false);
  assert.equal((await api.storageGet(['enabled'])).enabled, true);
  assert.equal((await api.queryActiveTab()).id, 42);
  assert.equal((await api.sendTabMessage(42, { action: 'getPageStats' })).count, 5);
  assert.equal((await api.sendRuntimeMessage({ action: 'ping' })).pong, 'ping');

  api.onRuntimeMessage(async (req) => (req.action === 'asyncTest' ? { ok: 1 } : undefined));
  const response = await new Promise((resolve) => {
    const keepOpen = runtimeListener({ action: 'asyncTest' }, {}, resolve);
    assert.equal(keepOpen, true);
  });
  assert.deepEqual(response, { ok: 1 });
});

// =========================================================================
// 2. RULES.JS LINGUISTIC, FALSE-POSITIVE, PARITY & REDOS TESTS
// =========================================================================

test('rules.js: zero false positives across TR/EN/DE/handles/URLs/code corpus', () => {
  const clean = [
    // User-reported & newly fixed
    'öfke', 'o\u0308fke', 'Öfke kontrolü', 'Gott', 'Gottes', 'Gott sei Dank', '@mmkaya', 'hello @mmkaya', '@amk_user',
    'Kodum çalışmıyor', 'Kodumu düzelttim', 'Koduma baktım', 'kodumuz temiz',
    'I have gotten better', 'gotten', 'forgotten', 'cock-a-doodle-doo', 'cock-a-doodle',
    // Turkish everyday & culinary kaşar context
    'Çok sık görüşürüz', 'sık sık', 'Canımı çok sıktı', 'sıktın artık', 'sıkıntı', 'sıkıcı',
    'götürmek', 'götürdü', 'götürür', 'döllenme', 'dölleme', 'dölüt', 'dölyatağı',
    'sikke', 'sikkim', 'skim', 'eski kaşar', 'kaşar peyniri', 'kaşarlı tost', 'taze kaşar', 'rende kaşar', 'dilim kaşar',
    'fukara', 'müsait', 'bokeh', 'boksör', 'bokmål', 'bok choy', 'boku no hero', 'Ankara', 'piçuta',
    'Amina is here', 'sokak', 'koyun', 'koydum', 'anahtar', 'anadolu',
    // German everyday
    'Götter', 'Göttin', 'Göttingen', 'Göttinger', 'göttlich', 'göttliche', 'Götze', 'Göteborg',
    'Architektur', 'pusten', 'Pusteblume', 'Damm', 'Kakadu', 'fickle', 'fickleness',
    'Das Buch ist sehr dick', 'dünn und dick', 'dick und dünn', 'dick aufgetragen', 'Er hat ein Ass gezogen',
    'Das Ass', 'Herz Ass', 'Pik-Ass', 'Ass im Ärmel', 'FC Köln', 'Scheibe', 'entscheiden', 'Hürde',
    // English everyday
    'scunthorpe', 'shiitake', 'shitake', 'mishit', 'shittim', 'cocktail', 'cockpit', 'cockroach',
    'peacock', 'cocksure', 'cocky', 'booby trap', 'blue-footed booby', 'blue tit', 'tit for tat',
    'pussycat', 'pussywillow', 'prickly', 'prickle', 'assess', 'asset', 'classic', 'dickens',
    'Fukushima', 'Fukuoka', 'H2O (aq)', 'NaCl(aq)', 'NaCl (aq.)', 'document', 'assassin', 'retardant',
    // Handles, emails, URLs, code, filenames, numbers
    'user_amk_id', 'my_fuck_var', 'foo_fuck_bar', 'amk_config',
    'foo@amk.com', 'user@fuck.com',
    'https://github.com/siktir/repo', 'https://foo.com/fuck-it', 'github.com/user/fuck-repo', 'x.com/amk_dev',
    'subtitles.ass', 'file.sik.js', 'aq.ts', '12:34', '0x1234',
    // Multi-line non-adjacent letters must not trigger horizontal spaced rules
    'a\nm\nk', 'o\nç', 's\ni\nk\nt\ni\nr'
  ];

  for (const text of clean) {
    const matches = Rules.findProfanityMatches(text);
    assert.deepEqual(matches, [], `False positive on: ${JSON.stringify(text)}`);
  }

  // German page-lang context for standalone "dick" and "Ass"
  assert.deepEqual(Rules.findProfanityMatches('dick', { pageLang: 'de' }), []);
  assert.deepEqual(Rules.findProfanityMatches('Ass', { pageLang: 'de' }), []);
  assert.equal(Rules.findProfanityMatches('suck my dick', { pageLang: 'de' }).length, 1);
});

test('rules.js: catches TR/EN/DE/leetspeak/multi-word/decomposed/spaced/subtitle profanity accurately', () => {
  const profane = [
    'amk', 'a.m.k', 'a m k', 'aq', 'amına koyayım', 'amınakoyayım', 'amınakoyim', 'amcık',
    'orospu çocuğu', 'o r o s p u', 'oç', 'o ç', 'piç', 'boktan', 'döl israfı',
    'siktir git', 's i k t i r', 'sikim', 'hasiktir', 'sktr', 'götveren', 'götten', 'gotten ver',
    'yarrak', 'taşak', 'pezevenk', 'gavat', 'yavşak', 'kodumun hayatı', 'koyduğumun', 'koyduğum',
    'ananı sikeyim', 'ananısikeyim', 'i\u0307bne',
    'fuck', 'f*ck', 'f u c k', 'phuck', 'motherfucker', 'm0therfucker', 'bullshit', 'sh1t', 'shyt',
    'asshole', 'bitch', 'cunt', 'dickhead', 'pussy', 'whore', 'bastard', 'goddamn', 'wanker', 'stfu', 'wtf',
    'Arschloch', 'ficken', 'verfickt', 'Scheiße', 'Hurensohn', 'Fotze', 'Wichser', 'Drecksau', 'Missgeburt',
    '[ __ ]', 'f***', 'sh**'
  ];

  for (const text of profane) {
    const matches = Rules.findProfanityMatches(text);
    assert.ok(matches.length >= 1, `Missed profanity: ${JSON.stringify(text)}`);
  }
});

test('rules.js: NFD combining-mark endIndex mapping preserves clean words and leaves no orphaned combining marks', () => {
  const res1 = Rules.filterTextContent('bu i\u0307bne gitti', 'censor', true, '*');
  assert.equal(res1.count, 1);
  assert.ok(!/\u0307/.test(res1.text.replace(/^bu i\u0307?/, '')), `Orphaned combining mark in ${JSON.stringify(res1.text)}`);
  assert.ok(res1.text.startsWith('bu ') && res1.text.endsWith(' gitti'));

  const res2 = Rules.filterTextContent('o\u0308fke ve siktir\u0307 burada', 'censor', true, '*');
  assert.equal(res2.count, 1);
  assert.ok(res2.text.startsWith('o\u0308fke ve s'), `Expected clean o\\u0308fke preserved, got ${JSON.stringify(res2.text)}`);
  assert.ok(!/\*/.test(res2.text.slice(0, 8)));
  assert.ok(!/\u0307/.test(res2.text.slice(8)), `Orphaned combining mark after censor in ${JSON.stringify(res2.text)}`);
});

test('rules.js: single-pass censor + preserveFirst NEVER double-counts matches', () => {
  const cases = [
    ['fuck', 'f***'],
    ['shit', 's***'],
    ['siktir', 's*****'],
    ['amcık', 'a****'],
    ['bitch', 'b****'],
    ['cunt', 'c***'],
    ['dick', 'd***'],
    ['dölün', 'd****'],
    ['asshole', 'a******']
  ];

  for (const [word, expected] of cases) {
    const res = Rules.filterTextContent(word, 'censor', true, '*');
    assert.equal(res.text, expected, `Unexpected output for ${word}`);
    assert.equal(res.count, 1, `Double-count bug on ${word}: got count=${res.count}`);
  }
});

test('rules.js: remove mode collapses seam double-space without touching unrelated spacing', () => {
  assert.equal(Rules.filterTextContent('what the fuck man', 'remove').text, 'what man');
  assert.equal(Rules.filterTextContent('hello   world fuck ok', 'remove').text, 'hello   world ok');
  assert.equal(Rules.filterTextContent('damn', 'censor', false, '#').text, '####');
  assert.equal(Rules.filterTextContent('damn', 'censor', true, '•').text, 'd•••');
});

test('rules.js: zero-ReDoS stress test on 20k-50k adversarial strings (< 50 ms each)', () => {
  // Warm up V8 RegExp JIT once
  Rules.filterTextContent('warmup fuck siktir', 'remove');

  const evil = [
    'a'.repeat(50000),
    'f' + '*'.repeat(20000) + 'x',
    'a' + '*'.repeat(20000) + 'x',
    'x' + '!'.repeat(20000) + 'x',
    'x' + '@'.repeat(20000) + 'x',
    'x' + '$'.repeat(20000) + 'x',
    'p' + 'u' + 's'.repeat(20000) + '!',
    'f' + 'a' + 'g'.repeat(20000) + '!',
    's' + 'i' + 't'.repeat(20000) + '!',
    'y' + 'a' + 'r'.repeat(20000) + '!',
    'n' + 'i' + 'g'.repeat(20000) + '!',
    's.i.k.'.repeat(4000)
  ];

  for (const s of evil) {
    const t0 = performance.now();
    Rules.filterTextContent(s, 'remove');
    const elapsed = performance.now() - t0;
    assert.ok(elapsed < 50, `ReDoS slowdown (${elapsed.toFixed(1)} ms) on ${s.slice(0, 12)}...`);
  }
});

// =========================================================================
// 3. BACKGROUND.JS SUBTITLE PARSERS & FILTERRESPONSEDATA ENGINE TESTS
// =========================================================================

const BG = require(path.join(EXT_DIR, 'background.js'));
const TT = () => (fs.existsSync(path.join(EXT_DIR, 'timedtext.js')) ? require(path.join(EXT_DIR, 'timedtext.js')) : BG);

test('background.js: json3 word-level muting, unmuteDelay=0, and cross-segment space cleanup', () => {
  const payload = JSON.stringify({
    events: [{
      tStartMs: 1000,
      dDurationMs: 2500,
      segs: [
        { utf8: 'what' },
        { utf8: ' the', tOffsetMs: 300 },
        { utf8: ' fuck', tOffsetMs: 600 },
        { utf8: ' man', tOffsetMs: 1000 }
      ]
    }]
  });

  const res0 = TT().processJson3Payload(payload, 'en', { filterMode: 'remove', unmuteDelay: 0 });
  assert.equal(res0.wordLevel, true);
  assert.equal(res0.blockedCount, 1);
  // Word start = 1600 - 140 prePad = 1460; word end = 2000; unmuteDelay = 0 -> [1460, 2000]
  assert.deepEqual(res0.baseIntervals, [[1460, 2000]]);
  assert.deepEqual(res0.intervals, [[1460, 2000]]);

  const parsed = JSON.parse(res0.modifiedText);
  const rendered = parsed.events[0].segs.map(s => s.utf8).join('');
  assert.equal(rendered, 'what man');

  const res150 = TT().processJson3Payload(payload, 'en', { filterMode: 'remove', unmuteDelay: 150 });
  assert.deepEqual(res150.intervals, [[1460, 2150]]);
});

test('background.js: json3 multi-segment profanity in censor + preserveFirst mode', () => {
  const payload = JSON.stringify({
    events: [{
      tStartMs: 5000,
      dDurationMs: 2000,
      segs: [
        { utf8: 'f' },
        { utf8: 'uck', tOffsetMs: 120 },
        { utf8: ' yeah', tOffsetMs: 500 }
      ]
    }]
  });

  const res = TT().processJson3Payload(payload, 'en', {
    filterMode: 'censor',
    preserveFirst: true,
    censorChar: '*',
    unmuteDelay: 0
  });
  assert.equal(res.blockedCount, 1);
  const parsed = JSON.parse(res.modifiedText);
  assert.equal(parsed.events[0].segs.map(s => s.utf8).join(''), 'f*** yeah');
});

test('background.js: srv3 XML gets word-level <s t> muting, multi-segment profanity & astral entities', () => {
  const xml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<timedtext><body>',
    '<p t="10000" d="3000"><s>hello</s><s t="400"> ananı</s><s t="900"> sikeyim</s><s t="1500"> &apos;ok&apos; &#x1F600;</s></p>',
    '</body></timedtext>'
  ].join('');

  const res = TT().processXmlPayload(xml, 'tr', { filterMode: 'remove', unmuteDelay: 0 });
  assert.equal(res.wordLevel, true);
  assert.equal(res.blockedCount, 1);
  assert.ok(!res.modifiedText.includes('ananı'));
  assert.ok(!res.modifiedText.includes('sikeyim'));
  assert.ok(res.modifiedText.includes("'ok'"));
  assert.ok(res.modifiedText.includes('😀'));
  // Word starts at 10000 + 400 - 140 = 10260, ends at 10000 + 1500 = 11500
  assert.deepEqual(res.baseIntervals, [[10260, 11500]]);
});

test('background.js: classic XML <text> payload cleaning and timing', () => {
  const xml = '<transcript><text start="12.5" dur="2.0">Oh shit &amp; wow</text></transcript>';
  const res = TT().processXmlPayload(xml, 'en', { filterMode: 'censor', preserveFirst: true, censorChar: '#', unmuteDelay: 100 });
  assert.equal(res.blockedCount, 1);
  assert.equal(res.modifiedText, '<transcript><text start="12.5" dur="2.0">Oh s### &amp; wow</text></transcript>');
  assert.deepEqual(res.intervals, [[12420, 14600]]);
});

test('background.js: WebVTT preserves inline <c> tags & computes word-level intervals', () => {
  const vtt = [
    'WEBVTT',
    '',
    '00:00:01.000 --> 00:00:04.000',
    'what<00:00:01.400><c> the</c><00:00:01.800><c> fuck</c><00:00:02.300><c> man</c>'
  ].join('\n');

  const res = TT().processVttPayload(vtt, 'en', { filterMode: 'remove', unmuteDelay: 0 });
  assert.equal(res.wordLevel, true);
  assert.equal(res.blockedCount, 1);
  assert.ok(!res.modifiedText.includes('fuck'));
  assert.ok(res.modifiedText.includes('<00:00:01.800><c>'));
  assert.ok(res.modifiedText.includes('<00:00:02.300><c> man</c>'));
  assert.deepEqual(res.baseIntervals, [[1660, 2300]]);
});

test('background.js: YouTube Live (sq) chunk merging & 90s pruning', () => {
  BG._tabSchedules.clear();
  const s1 = BG.storeTabSchedule(99, {
    videoId: 'liveVid1',
    baseIntervals: [[1000, 1600]],
    intervals: [[1000, 1750]],
    wordLevel: true,
    blockedCount: 1
  }, true);
  assert.deepEqual(s1.baseIntervals, [[1000, 1600]]);

  const s2 = BG.storeTabSchedule(99, {
    videoId: 'liveVid1',
    baseIntervals: [[4000, 4700]],
    intervals: [[4000, 4850]],
    wordLevel: true,
    blockedCount: 1
  }, true);
  assert.deepEqual(s2.baseIntervals, [[1000, 1600], [4000, 4700]]);

  // Far later chunk > 90s ahead prunes old 1000..1600 interval
  const s3 = BG.storeTabSchedule(99, {
    videoId: 'liveVid1',
    baseIntervals: [[120000, 121000]],
    intervals: [[120000, 121150]],
    wordLevel: true,
    blockedCount: 1
  }, true);
  assert.deepEqual(s3.baseIntervals, [[120000, 121000]]);
});

test('background.js: full Firefox webRequest.filterResponseData simulation (cold-start, whitelisted ancestor, passthrough)', async () => {
  let onBeforeRequestCb = null;
  let onMessageCb = null;
  const sentTabMessages = [];
  const storageState = { enabled: true, filterMode: 'remove', unmuteDelay: 0, whitelistedDomains: ['exempt.example'] };
  let resolveStorageGate;
  const storageGate = new Promise(r => { resolveStorageGate = r; });

  const filters = new Map();

  const mockBrowser = {
    runtime: {
      id: 'cleanweb-v3@mmkaya.github.io',
      onMessage: { addListener(fn) { onMessageCb = fn; } }
    },
    storage: {
      local: {
        async get() { await storageGate; return { ...storageState }; },
        async set(patch) { Object.assign(storageState, patch); }
      },
      onChanged: { addListener() {} }
    },
    tabs: {
      async sendMessage(tabId, msg) { sentTabMessages.push({ tabId, msg }); return { ok: true }; },
      onRemoved: { addListener() {} }
    },
    webRequest: {
      onBeforeRequest: {
        addListener(fn) { onBeforeRequestCb = fn; }
      },
      filterResponseData(reqId) {
        const written = [];
        const f = {
          written,
          closed: false,
          write(buf) { written.push(Buffer.from(buf)); },
          close() { f.closed = true; }
        };
        filters.set(reqId, f);
        return f;
      }
    }
  };

  const sandbox = {
    browser: mockBrowser,
    URL, TextDecoder, TextEncoder, Uint8Array, setTimeout, clearTimeout, Date, Math, Number, Array, Map, Set, Promise, Object, JSON, Error, RegExp, console
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), sandbox);
  runOptionalTimedText(sandbox, EXT_DIR);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'background.js'), 'utf8'), sandbox);

  // 1. Cold-start request arrives BEFORE storage finishes loading!
  onBeforeRequestCb({
    requestId: 'req-cold',
    tabId: 10,
    url: 'https://www.youtube.com/api/timedtext?v=vidCold&lang=en&fmt=json3'
  });
  const fCold = filters.get('req-cold');
  const rawPayload = JSON.stringify({
    events: [{ tStartMs: 2000, dDurationMs: 1500, segs: [{ utf8: 'oh' }, { utf8: ' shit', tOffsetMs: 300 }] }]
  });
  fCold.ondata({ data: new TextEncoder().encode(rawPayload).buffer });
  const stopPromise = fCold.onstop();
  resolveStorageGate();
  await stopPromise;

  assert.equal(fCold.closed, true);
  const outCold = Buffer.concat(fCold.written).toString('utf8');
  assert.ok(!outCold.includes('shit'));
  assert.equal(sentTabMessages.length, 1);
  assert.equal(sentTabMessages[0].msg.schedule.videoId, 'vidCold');
  assert.deepEqual(JSON.parse(JSON.stringify(sentTabMessages[0].msg.schedule.intervals)), [[2160, 2820]]);

  // 1b. Malformed JSON -> catch fallback passes raw bytes untouched
  onBeforeRequestCb({
    requestId: 'req-badjson',
    tabId: 10,
    url: 'https://www.youtube.com/api/timedtext?v=vidBad&lang=en&fmt=json3'
  });
  const fBad = filters.get('req-badjson');
  const badBytes = new TextEncoder().encode('{not-valid-json');
  fBad.ondata({ data: badBytes.buffer });
  await fBad.onstop();
  assert.equal(fBad.closed, true);
  assert.equal(Buffer.concat(fBad.written).toString('utf8'), '{not-valid-json');

  // 1c. Oversized payload (> 10 MB) -> passthrough without buffering OOM
  onBeforeRequestCb({
    requestId: 'req-huge',
    tabId: 10,
    url: 'https://www.youtube.com/api/timedtext?v=vidHuge&lang=en&fmt=json3'
  });
  const fHuge = filters.get('req-huge');
  const chunk6MB = new Uint8Array(6 * 1024 * 1024);
  fHuge.ondata({ data: chunk6MB.buffer });
  fHuge.ondata({ data: chunk6MB.buffer });
  await fHuge.onstop();
  assert.equal(fHuge.closed, true);
  const totalOutBytes = fHuge.written.reduce((acc, b) => acc + b.byteLength, 0);
  assert.equal(totalOutBytes, 12 * 1024 * 1024);

  // 2. Embedded YouTube inside AI-exempt ancestor (claude.ai) -> untouched passthrough
  onBeforeRequestCb({
    requestId: 'req-exempt',
    tabId: 11,
    url: 'https://www.youtube.com/api/timedtext?v=vidEx&lang=en&fmt=json3',
    frameAncestors: [{ url: 'https://claude.ai/chat/123' }]
  });
  assert.equal(filters.has('req-exempt'), false);

  // 3. Centralized incrementBlockedCount
  const incRes = await onMessageCb({ action: 'incrementBlockedCount', delta: 4 }, { tab: { id: 10 } });
  assert.equal(incRes.ok, true);
  await new Promise(r => setTimeout(r, 420));
  assert.equal(storageState.totalBlockedCount, 4);
});

// =========================================================================
// 4. CONTENT.JS TIER 1 SCHEDULER, USER-MUTE PRESERVATION & LIFECYCLE TESTS
// =========================================================================

test('content.js: Tier 1 mute timing, user-mute preservation, dynamic unmuteDelay, and live deactivate/activate', async () => {
  let onMessageCb = null;
  let onStorageChangedCb = null;
  const runtimeCalls = [];
  const docListeners = new Map();
  const videoListeners = new Map();
  let observerConnected = false;

  const mockVideo = {
    tagName: 'VIDEO',
    isConnected: true,
    paused: false,
    ended: false,
    muted: false,
    currentTime: 0,
    playbackRate: 1,
    textTracks: [],
    addEventListener(ev, fn) {
      if (!videoListeners.has(ev)) videoListeners.set(ev, []);
      videoListeners.get(ev).push(fn);
    }
  };

  const mockBody = {
    nodeType: 1,
    tagName: 'BODY',
    isConnected: true,
    isContentEditable: false
  };

  const mockDoc = {
    readyState: 'complete',
    body: mockBody,
    documentElement: { lang: 'en', nodeType: 1, tagName: 'HTML' },
    getElementsByClassName: () => [],
    getElementsByTagName: (tag) => (tag === 'video' ? [mockVideo] : []),
    querySelectorAll: () => [],
    createTreeWalker: () => ({ nextNode: () => null }),
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    }
  };

  class MockMutationObserver {
    constructor(cb) { this.cb = cb; }
    observe() { observerConnected = true; }
    disconnect() { observerConnected = false; }
  }

  const mockBrowser = {
    runtime: {
      id: 'cleanweb-v3@mmkaya.github.io',
      async sendMessage(msg) { runtimeCalls.push(msg); return { schedule: null }; },
      onMessage: { addListener(fn) { onMessageCb = fn; } }
    },
    storage: {
      local: {
        async get() { return { enabled: true, muteAudio: true, unmuteDelay: 0, whitelistedDomains: [] }; },
        async set() {}
      },
      onChanged: { addListener(fn) { onStorageChangedCb = fn; } }
    }
  };

  const sandbox = {
    browser: mockBrowser,
    window: {
      location: { hostname: 'www.youtube.com', href: 'https://www.youtube.com/watch?v=testVid99' },
      addEventListener() {},
      requestIdleCallback: (fn) => setTimeout(() => fn({ timeRemaining: () => 10 }), 0)
    },
    document: mockDoc,
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_FRAGMENT_NODE: 11 },
    NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 },
    MutationObserver: MockMutationObserver,
    ShadowRoot: class ShadowRoot {},
    URL, performance, setTimeout, clearTimeout, Date, Math, Number, Array, Map, Set, Promise, Object, JSON, Error, RegExp, console
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), sandbox);
  runOptionalTimedText(sandbox, EXT_DIR);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), sandbox);

  // Let async init() settle
  await new Promise(r => setTimeout(r, 20));
  assert.equal(observerConnected, true);

  // Push Tier 1 schedule: profanity between 5000ms and 5600ms (baseIntervals)
  mockVideo.currentTime = 5.2; // Inside [5000, 5600]
  const sched = {
    videoId: 'testVid99',
    scheduleKey: 'testVid99|en|json3|vod',
    lang: 'en',
    format: 'json3',
    wordLevel: true,
    baseIntervals: [[5000, 5600]],
    intervals: [[5000, 5600]],
    blockedCount: 2
  };
  await onMessageCb({ action: 'cleanwebTimedTextSchedule', schedule: sched }, {});
  assert.equal(mockVideo.muted, true, 'Video should mute immediately inside interval');

  // Re-sending exact same schedule MUST NOT double-count pageBlockedCount
  await onMessageCb({ action: 'cleanwebTimedTextSchedule', schedule: sched }, {});
  const stats = await onMessageCb({ action: 'getPageStats' }, {});
  assert.equal(stats.count, 2, 'Schedule deduplication prevented double-counting');
  assert.equal(stats.turboActive, true);

  // Move to 5.75s (outside 5600ms when unmuteDelay=0) -> seeked -> should unmute!
  mockVideo.currentTime = 5.75;
  (videoListeners.get('seeked') || []).forEach(fn => fn());
  assert.equal(mockVideo.muted, false, 'Video should unmute at 5.75s with unmuteDelay=0');

  // Live update unmuteDelay from 0 -> 300ms (effective end becomes 5900ms -> 5.75s is now INSIDE!)
  onStorageChangedCb({ unmuteDelay: { oldValue: 0, newValue: 300 } }, 'local');
  assert.equal(mockVideo.muted, true, 'Dynamic unmuteDelay=300ms immediately re-muted at 5.75s');

  // Whitelisting youtube.com via storage.onChanged IMMEDIATELY deactivates observer & unmutes!
  onStorageChangedCb({ whitelistedDomains: { oldValue: [], newValue: ['youtube.com'] } }, 'local');
  assert.equal(observerConnected, false, 'Whitelisting must disconnect MutationObserver immediately');
  assert.equal(mockVideo.muted, false, 'Whitelisting must unmute audio immediately');

  // Re-enabling (removing from whitelist) with user ALREADY muted preserves user mute!
  mockVideo.muted = true; // User intentionally muted video!
  mockVideo.currentTime = 5.2;
  onStorageChangedCb({ whitelistedDomains: { oldValue: ['youtube.com'], newValue: [] } }, 'local');
  assert.equal(observerConnected, true, 'Removing from whitelist immediately reactivates observer');
  await onMessageCb({ action: 'cleanwebTimedTextSchedule', schedule: sched }, {});
  mockVideo.currentTime = 8.0; // Clean part of video
  (videoListeners.get('seeked') || []).forEach(fn => fn());
  assert.equal(mockVideo.muted, true, 'CleanWeb MUST preserve pre-existing user mute state');
});

test('content.js: Tier 2 TextTrack cuechange filters cue & restores pre-existing user mute state', async () => {
  let trackCueListener = null;
  let videoPauseListener = null;

  const mockCue = { text: 'What the fuck is happening' };
  const mockTrack = {
    kind: 'subtitles',
    language: 'en',
    mode: 'showing',
    activeCues: [mockCue],
    addEventListener(ev, fn) { if (ev === 'cuechange') trackCueListener = fn; }
  };

  const mockVideo = {
    tagName: 'VIDEO',
    isConnected: true,
    paused: false,
    ended: false,
    muted: true, // User intentionally started muted!
    currentTime: 10,
    playbackRate: 1,
    textTracks: [mockTrack],
    addEventListener(ev, fn) { if (ev === 'pause') videoPauseListener = fn; }
  };

  const mockDoc = {
    readyState: 'complete',
    body: { nodeType: 1, tagName: 'BODY', isConnected: true, isContentEditable: false },
    documentElement: { lang: 'en', nodeType: 1, tagName: 'HTML' },
    getElementsByClassName: () => [],
    getElementsByTagName: (tag) => (tag === 'video' ? [mockVideo] : []),
    querySelectorAll: () => [],
    createTreeWalker: () => ({ nextNode: () => null }),
    addEventListener() {}
  };

  const mockBrowser = {
    runtime: {
      id: 'cleanweb-v3@mmkaya.github.io',
      async sendMessage() { return { ok: true }; },
      onMessage: { addListener() {} }
    },
    storage: {
      local: {
        async get() { return { enabled: true, filterMode: 'censor', preserveFirst: true, censorChar: '*', muteAudio: true, unmuteDelay: 0 }; },
        async set() {}
      },
      onChanged: { addListener() {} }
    }
  };

  const sandbox = {
    browser: mockBrowser,
    window: {
      location: { hostname: 'www.netflix.com', href: 'https://www.netflix.com/watch/123' },
      addEventListener() {},
      requestIdleCallback: (fn) => setTimeout(() => fn({ timeRemaining: () => 10 }), 0)
    },
    document: mockDoc,
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_FRAGMENT_NODE: 11 },
    NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 },
    MutationObserver: class { observe() {} disconnect() {} },
    ShadowRoot: class ShadowRoot {},
    URL, performance, setTimeout, clearTimeout, Date, Math, Number, Array, Map, Set, Promise, Object, JSON, Error, RegExp, console
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), sandbox);
  runOptionalTimedText(sandbox, EXT_DIR);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), sandbox);

  await new Promise(r => setTimeout(r, 20));
  assert.ok(trackCueListener, 'TextTrack cuechange listener must be attached');

  // Trigger profanity cue
  trackCueListener();
  assert.equal(mockCue.text, 'What the f*** is happening');
  assert.equal(mockVideo.muted, true);

  // Trigger pause -> unmuteVideoAudio MUST restore user's original muted=true!
  assert.ok(videoPauseListener);
  videoPauseListener();
  assert.equal(mockVideo.muted, true, 'Tier 2/3 unmuteVideoAudio must preserve pre-existing user muted=true');

  // Now user unmutes video, profanity triggers mute, then pause restores muted=false
  mockVideo.muted = false;
  mockCue.text = 'Holy shit man';
  trackCueListener();
  assert.equal(mockCue.text, 'Holy s*** man');
  assert.equal(mockVideo.muted, true);
  videoPauseListener();
  assert.equal(mockVideo.muted, false, 'Tier 2/3 unmuteVideoAudio restores muted=false when user was unmuted');
});

// =========================================================================
// 5. TIMEDTEXT.JS EDGE-CASE & UMD MODULE CONTRACT TESTS (R1 / R2)
// =========================================================================

test('timedtext.js: UMD globalThis + module.exports contract and applyUnmuteDelayToIntervals', () => {
  const TimedText = loadTimedTextModule();
  for (const fn of [
    'decodeXmlEntities',
    'encodeXmlEntities',
    'processSegmentedCue',
    'processJson3Payload',
    'processXmlPayload',
    'processVttPayload',
    'processTimedTextPayload',
    'applyUnmuteDelayToIntervals'
  ]) {
    assert.equal(typeof TimedText[fn], 'function', `Missing timedtext.js export: ${fn}`);
  }
  assert.deepEqual(
    TimedText.applyUnmuteDelayToIntervals([[1000, 1500], [1600, 2000]], 150),
    [[1000, 2150]]
  );
});

test('timedtext.js: processXmlPayload ignores self-closing <p/>, <text/>, <s/> and clamps missing <p> d', () => {
  const TimedText = loadTimedTextModule();

  // Self-closing spacer tags must NEVER swallow subsequent cues
  const xmlSelfClosing = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<timedtext><body>',
    '<p t="500" d="300"/>',
    '<p t="2000" d="2000"><s>hello</s><s t="200"/><s t="400"> fuck</s></p>',
    '<text start="5.0" dur="1.0"/>',
    '<text start="7.0" dur="2.0">holy shit</text>',
    '</body></timedtext>'
  ].join('');

  const resSelf = TimedText.processXmlPayload(xmlSelfClosing, 'en', { filterMode: 'remove', unmuteDelay: 0 });
  assert.equal(resSelf.blockedCount, 2);
  assert.ok(!resSelf.modifiedText.includes('fuck'));
  assert.ok(!resSelf.modifiedText.includes('shit'));
  assert.ok(resSelf.modifiedText.includes('<p t="500" d="300"/>'));
  assert.ok(resSelf.modifiedText.includes('<text start="5.0" dur="1.0"/>'));

  // Missing d on <p> clamps to next <p>'s t timestamp
  const xmlMissingD = [
    '<timedtext><body>',
    '<p t="1000"><s>fuck</s></p>',
    '<p t="2400" d="1000"><s>clean</s></p>',
    '</body></timedtext>'
  ].join('');

  const resMissingD = TimedText.processXmlPayload(xmlMissingD, 'en', { filterMode: 'remove', unmuteDelay: 0 });
  assert.equal(resMissingD.blockedCount, 1);
  assert.deepEqual(resMissingD.baseIntervals, [[920, 2400]]);
});

test('timedtext.js: processVttPayload skips NOTE/STYLE/REGION blocks (even with -->) and splits whitespace-only cue breaks', () => {
  const TimedText = loadTimedTextModule();
  const vtt = [
    'WEBVTT',
    '',
    'NOTE This comment mentions 00:00:00.000 --> 00:00:01.000 fuck',
    '',
    'STYLE',
    '::cue { color: white; } /* 00:00:01.000 --> 00:00:02.000 shit */',
    '   ',
    'REGION',
    'id:r1 00:00:02.000 --> 00:00:03.000',
    '\t',
    '00:00:05.000 --> 00:00:07.000',
    'What the fuck man'
  ].join('\r\n');

  const res = TimedText.processVttPayload(vtt, 'en', { filterMode: 'remove', unmuteDelay: 0 });
  assert.equal(res.blockedCount, 1, 'Only actual cue should be filtered; NOTE/STYLE/REGION skipped');
  assert.ok(res.modifiedText.includes('NOTE This comment mentions'));
  assert.ok(res.modifiedText.includes('What man'));
  assert.deepEqual(res.baseIntervals, [[4920, 7000]]);
});

test('timedtext.js: processSegmentedCue cleans empty middle and leading/trailing seam spaces in remove mode', () => {
  const TimedText = loadTimedTextModule();
  const opts = { filterMode: 'remove', preserveFirst: false, censorChar: '*', unmuteDelay: 0 };

  const mid = TimedText.processSegmentedCue([
    { text: 'what ', offsetMs: 0, hasOffset: true },
    { text: '', offsetMs: 150, hasOffset: true },
    { text: 'fuck', offsetMs: 300, hasOffset: true },
    { text: ' man', offsetMs: 600, hasOffset: true }
  ], 1000, 1500, { pageLang: 'en' }, opts);
  assert.equal(mid.blockedCount, 1);
  assert.equal(mid.texts.join('').trim().replace(/\s+/g, ' '), 'what man');
  assert.ok(!/  /.test(mid.texts.join('')), `Double space leaked in ${JSON.stringify(mid.texts)}`);

  const lead = TimedText.processSegmentedCue([
    { text: 'fuck', offsetMs: 0, hasOffset: true },
    { text: ' man', offsetMs: 300, hasOffset: true }
  ], 1000, 1500, { pageLang: 'en' }, opts);
  assert.equal(lead.texts.join(''), 'man', `Leading seam space leaked: ${JSON.stringify(lead.texts)}`);

  const trail = TimedText.processSegmentedCue([
    { text: 'what ', offsetMs: 0, hasOffset: true },
    { text: 'fuck', offsetMs: 300, hasOffset: true }
  ], 1000, 1500, { pageLang: 'en' }, opts);
  assert.equal(trail.texts.join(''), 'what', `Trailing seam space leaked: ${JSON.stringify(trail.texts)}`);
});

// =========================================================================
// 6. CONTENT.JS MUTE COORDINATOR, SPA NAV, BUFFERING, OBSERVER & WALKER TESTS
// =========================================================================

function createMockDomEnv({
  hostname = 'www.youtube.com',
  href = 'https://www.youtube.com/watch?v=vidA',
  ancestorOrigins = [],
  referrer = '',
  lang = 'en',
  storageInitial = { enabled: true, filterMode: 'remove', muteAudio: true, unmuteDelay: 0, whitelistedDomains: [] },
  fetchImpl = null,
  xhrFactory = null,
  deferStorage = null
} = {}) {
  const winTarget = new EventTarget();
  const docTarget = new EventTarget();
  const runtimeListeners = [];
  const storageListeners = [];
  const runtimeCalls = [];
  const store = { ...storageInitial };
  let rectCalls = 0;
  let observerInstance = null;
  const allObservers = [];
  const openChannels = [];

  class MockText {
    constructor(val, parent = null) {
      this.nodeType = 3;
      this.nodeValue = val;
      this.parentElement = parent;
      this.parentNode = parent;
      this.isConnected = true;
    }
    get length() { return (this.nodeValue || '').length; }
  }

  class MockElement {
    constructor(tagName = 'DIV', { id = '', className = '', attrs = {}, isContentEditable = false } = {}) {
      this.nodeType = 1;
      this.tagName = tagName.toUpperCase();
      this.id = id;
      this.className = className;
      this._attrs = { ...attrs };
      this.isContentEditable = isContentEditable;
      this.isConnected = true;
      this.parentElement = null;
      this.parentNode = null;
      this.childNodes = [];
      this.children = [];
      this._listeners = new Map();
    }
    appendChild(child) {
      child.parentElement = this;
      child.parentNode = this;
      this.childNodes.push(child);
      if (child.nodeType === 1) this.children.push(child);
      return child;
    }
    setAttribute(k, v) { this._attrs[k] = String(v); }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; }
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k); }
    getBoundingClientRect() {
      rectCalls++;
      return { left: 0, top: 0, right: 640, bottom: 360, width: 640, height: 360 };
    }
    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, []);
      this._listeners.get(ev).push(fn);
    }
    dispatchEvent(ev) {
      const list = this._listeners.get(ev.type || ev) || [];
      for (const fn of list) fn(typeof ev === 'string' ? { type: ev, target: this } : ev);
    }
    matches(selector) {
      const parts = selector.split(',').map(s => s.trim()).filter(Boolean);
      const clsList = String(this.className || '').split(/\s+/).filter(Boolean);
      for (const part of parts) {
        if (part.startsWith('.') && clsList.includes(part.slice(1))) return true;
        if (part.startsWith('#') && this.id === part.slice(1)) return true;
        if (/^[a-z0-9-]+$/i.test(part) && this.tagName === part.toUpperCase()) return true;
        const attrMatch = part.match(/^\[([^=\]]+)(?:="([^"]*)")?(?:\s*i)?\]$/);
        if (attrMatch) {
          const val = this.getAttribute(attrMatch[1]);
          if (attrMatch[2] === undefined ? val !== null : val === attrMatch[2]) return true;
        }
        const subMatch = part.match(/^\[class\*="([^"]+)"\]$/);
        if (subMatch && String(this.className || '').includes(subMatch[1])) return true;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode || cur.parentElement;
      }
      return false;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    querySelectorAll(selector) {
      const out = [];
      const walk = (el) => {
        for (const ch of el.children) {
          if (ch.matches(selector)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    getElementsByTagName(tag) {
      const want = tag.toUpperCase();
      const out = [];
      const walk = (el) => {
        for (const ch of el.children) {
          if (want === '*' || ch.tagName === want) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    getElementsByClassName(cls) {
      const out = [];
      const walk = (el) => {
        for (const ch of el.children) {
          if (String(ch.className || '').split(/\s+/).includes(cls)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    get textContent() {
      if (this.nodeType === 3) return this.nodeValue;
      return this.childNodes.map(c => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
    }
  }

  const body = new MockElement('BODY');
  const htmlEl = new MockElement('HTML', { attrs: { lang } });
  htmlEl.lang = lang;
  htmlEl.appendChild(body);

  const locationObj = {
    hostname,
    href,
    origin: new URL(href).origin,
    ancestorOrigins
  };

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.connected = false;
      this.target = null;
      allObservers.push(this);
      if (!observerInstance) observerInstance = this;
    }
    observe(target) {
      this.connected = true;
      this.target = target;
      if (target === body) observerInstance = this;
    }
    disconnect() { this.connected = false; }
  }

  function createTreeWalkerImpl(root, whatToShow, filter) {
    const visitedNodes = [];
    const SHOW_ELEMENT = 1;
    const SHOW_TEXT = 4;
    const acceptFn = filter && typeof filter.acceptNode === 'function' ? filter.acceptNode : () => 1;
    const queue = [];

    function collect(node) {
      const isEl = node.nodeType === 1;
      const isTxt = node.nodeType === 3;
      const matchesMask = (isEl && (whatToShow & SHOW_ELEMENT)) || (isTxt && (whatToShow & SHOW_TEXT));
      let decision = 3; // SKIP
      if (matchesMask) {
        decision = acceptFn(node);
        visitedNodes.push({ node, decision });
      }
      if (decision === 2) return; // FILTER_REJECT prunes entire subtree!
      if (decision === 1 && node !== root) queue.push(node);
      if (node.childNodes) {
        for (const ch of node.childNodes) collect(ch);
      }
    }
    collect(root);
    let idx = 0;
    return {
      _visited: visitedNodes,
      nextNode() { return idx < queue.length ? queue[idx++] : null; }
    };
  }

  const mockDoc = {
    readyState: 'complete',
    body,
    documentElement: htmlEl,
    referrer,
    visibilityState: 'visible',
    createTreeWalker: createTreeWalkerImpl,
    getElementsByClassName: (c) => body.getElementsByClassName(c),
    getElementsByTagName: (t) => body.getElementsByTagName(t),
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
    addEventListener: (ev, fn, opts) => docTarget.addEventListener(ev, fn, opts),
    removeEventListener: (ev, fn, opts) => docTarget.removeEventListener(ev, fn, opts),
    dispatchEvent: (ev) => docTarget.dispatchEvent(ev)
  };

  class TrackedMessageChannel extends MessageChannel {
    constructor() {
      super();
      openChannels.push(this);
    }
  }

  const mockWindow = {
    location: locationObj,
    document: mockDoc,
    history: {
      pushState(_s, _t, nextUrl) {
        const u = new URL(nextUrl, locationObj.href);
        locationObj.href = u.href;
        locationObj.hostname = u.hostname;
      }
    },
    addEventListener: (ev, fn, opts) => winTarget.addEventListener(ev, fn, opts),
    removeEventListener: (ev, fn, opts) => winTarget.removeEventListener(ev, fn, opts),
    dispatchEvent: (ev) => winTarget.dispatchEvent(ev),
    postMessage(data, _origin, transfer) {
      const ev = new Event('message');
      ev.data = data;
      ev.ports = Array.isArray(transfer) ? transfer : [];
      ev.source = mockWindow;
      ev.origin = locationObj.origin;
      winTarget.dispatchEvent(ev);
    },
    requestIdleCallback: (fn) => setTimeout(() => fn({ timeRemaining: () => 12 }), 0),
    fetch: fetchImpl || (async () => new Response('', { status: 200 })),
    XMLHttpRequest: xhrFactory || class {},
    MessageChannel: TrackedMessageChannel,
    CustomEvent,
    Event,
    MessageEvent,
    Response,
    Headers,
    URL,
    DOMParser: class {
      parseFromString(str) { return { parsedText: str, nodeType: 9 }; }
    }
  };
  mockWindow.window = mockWindow;
  mockWindow.self = mockWindow;
  mockWindow.top = ancestorOrigins.length ? {} : mockWindow;

  const mockBrowser = {
    runtime: {
      id: 'cleanweb-v3',
      async sendMessage(msg) { runtimeCalls.push(msg); return { schedule: null, ok: true }; },
      onMessage: { addListener(fn) { runtimeListeners.push(fn); } }
    },
    storage: {
      local: {
        async get() {
          if (deferStorage) await deferStorage;
          return { ...store };
        },
        async set(patch) { Object.assign(store, patch); }
      },
      onChanged: { addListener(fn) { storageListeners.push(fn); } }
    }
  };

  const activeTimers = new Set();
  let disposed = false;
  const trackedSetTimeout = (fn, ms, ...args) => {
    if (disposed) return 0;
    const id = setTimeout(() => {
      activeTimers.delete(id);
      if (!disposed) fn(...args);
    }, ms);
    activeTimers.add(id);
    return id;
  };
  const trackedClearTimeout = (id) => {
    activeTimers.delete(id);
    clearTimeout(id);
  };

  const sandbox = {
    browser: mockBrowser,
    window: mockWindow,
    self: mockWindow,
    top: mockWindow.top,
    document: mockDoc,
    location: locationObj,
    history: mockWindow.history,
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_FRAGMENT_NODE: 11 },
    NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 },
    MutationObserver: MockMutationObserver,
    ShadowRoot: class ShadowRoot {},
    CustomEvent,
    Event,
    MessageEvent,
    MessageChannel: TrackedMessageChannel,
    Response,
    Headers,
    DOMParser: mockWindow.DOMParser,
    XMLHttpRequest: mockWindow.XMLHttpRequest,
    fetch: mockWindow.fetch,
    crypto,
    URL, URLSearchParams, TextDecoder, TextEncoder, Uint8Array, ArrayBuffer,
    performance, setTimeout: trackedSetTimeout, clearTimeout: trackedClearTimeout,
    Date, Math, Number, Array, Map, Set, Promise, Object, JSON, Error, RegExp, console
  };
  mockWindow.setTimeout = trackedSetTimeout;
  mockWindow.clearTimeout = trackedClearTimeout;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  return {
    sandbox,
    mockWindow,
    mockDoc,
    body,
    htmlEl,
    locationObj,
    runtimeCalls,
    getRectCalls: () => rectCalls,
    resetRectCalls: () => { rectCalls = 0; },
    getObserver: () => observerInstance,
    emitRuntimeMessage: async (msg) => {
      for (const fn of runtimeListeners) {
        const res = await fn(msg, {});
        if (res !== undefined) return res;
      }
      return undefined;
    },
    emitStorageChange: (changes) => {
      for (const fn of storageListeners) fn(changes, 'local');
    },
    MockElement,
    MockText,
    cleanup() {
      disposed = true;
      for (const id of activeTimers) clearTimeout(id);
      activeTimers.clear();
      for (const ch of openChannels) {
        try { ch.port1.close(); } catch {}
        try { ch.port2.close(); } catch {}
      }
    }
  };
}

test('content.js: single mute coordinator handles overlapping Tier 1 + DOM mutes and preserves user mute', async () => {
  const env = createMockDomEnv();
  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 5.2;
    video.playbackRate = 1;
    video.textTracks = [];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    runOptionalTimedText(env.sandbox, EXT_DIR);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    // Push Tier 1 schedule -> Tier 1 mutes at 5.2s
    const sched = {
      videoId: 'vidA',
      scheduleKey: 'vidA|en|json3',
      lang: 'en',
      format: 'json3',
      wordLevel: true,
      baseIntervals: [[5000, 5600]],
      intervals: [[5000, 5600]],
      blockedCount: 1
    };
    await env.emitRuntimeMessage({ action: 'cleanwebTimedTextSchedule', schedule: sched });
    assert.equal(video.muted, true);

    // Move past Tier 1 interval -> unmuted
    video.currentTime = 7.0;
    video.dispatchEvent('seeked');
    assert.equal(video.muted, false);

    // User pre-mutes video, then Tier 1 + whitelist/unwhitelist cycles must preserve user mute=true
    video.muted = true;
    video.currentTime = 5.2;
    video.dispatchEvent('seeked');
    assert.equal(video.muted, true);
    video.currentTime = 7.0;
    video.dispatchEvent('seeked');
    assert.equal(video.muted, true, 'Single mute coordinator must preserve pre-existing user mute');
  } finally {
    env.cleanup();
  }
});

test('content.js: YouTube SPA navigation to home clears activeSchedule, effectiveIntervals & releases tier1 mute', async () => {
  const env = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=vidA'
  });
  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 5.2;
    video.playbackRate = 1;
    video.textTracks = [];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    runOptionalTimedText(env.sandbox, EXT_DIR);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    await env.emitRuntimeMessage({
      action: 'cleanwebTimedTextSchedule',
      schedule: {
        videoId: 'vidA',
        scheduleKey: 'vidA|en|json3',
        lang: 'en',
        format: 'json3',
        wordLevel: true,
        baseIntervals: [[5000, 5800]],
        intervals: [[5000, 5800]],
        blockedCount: 1
      }
    });
    assert.equal(video.muted, true);
    assert.equal((await env.emitRuntimeMessage({ action: 'getPageStats' })).turboActive, true);

    // SPA navigation to YouTube homepage (no videoId)
    env.mockWindow.history.pushState({}, '', 'https://www.youtube.com/');
    env.mockWindow.dispatchEvent(new Event('yt-navigate-finish'));
    await new Promise(r => setTimeout(r, 15));

    const stats = await env.emitRuntimeMessage({ action: 'getPageStats' });
    assert.equal(stats.turboActive, false, 'Stale schedule must clear on SPA navigation to non-watch page');
    assert.equal(video.muted, false, 'Tier 1 mute must release when navigating away from video');
  } finally {
    env.cleanup();
  }
});

test('content.js: buffering (waiting/stalled) pauses schedule timer and playing re-syncs', async () => {
  const env = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=vidBuf'
  });
  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 1.0; // Before [1050, 1400]
    video.playbackRate = 1;
    video.textTracks = [];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    runOptionalTimedText(env.sandbox, EXT_DIR);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    await env.emitRuntimeMessage({
      action: 'cleanwebTimedTextSchedule',
      schedule: {
        videoId: 'vidBuf',
        scheduleKey: 'vidBuf|en|json3',
        lang: 'en',
        format: 'json3',
        wordLevel: true,
        baseIntervals: [[1050, 1400]],
        intervals: [[1050, 1400]],
        blockedCount: 1
      }
    });
    assert.equal(video.muted, false);

    // Video stalls/buffers at currentTime=1.0 -> timer must NOT fire at +50ms while frozen!
    video.dispatchEvent('waiting');
    await new Promise(r => setTimeout(r, 80));
    assert.equal(video.muted, false, 'Buffering video must not mute prematurely via wall-clock drift');

    // Playback resumes inside profanity window -> playing event must re-sync and mute immediately!
    video.currentTime = 1.15;
    video.dispatchEvent('playing');
    assert.equal(video.muted, true, 'playing event must re-run syncTier1Schedule and mute inside interval');
  } finally {
    env.cleanup();
  }
});

test('content.js: embedded YouTube honors ancestorOrigins & referrer exclusion', async () => {
  const env = createMockDomEnv({
    hostname: 'www.youtube-nocookie.com',
    href: 'https://www.youtube-nocookie.com/embed/vidEmb',
    ancestorOrigins: ['https://claude.ai']
  });
  try {
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    runOptionalTimedText(env.sandbox, EXT_DIR);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    const obs = env.getObserver();
    assert.equal(Boolean(obs && obs.connected), false, 'Embed inside excluded ancestor must not activate observer');
    const stats = await env.emitRuntimeMessage({ action: 'getPageStats' });
    assert.equal(stats.isExcluded, true, 'getPageStats must reflect excluded ancestor origin');
  } finally {
    env.cleanup();
  }
});

test('content.js: MutationObserver triggers ZERO getBoundingClientRect calls & skips NON_SUBTITLE_UI_SELECTORS under 1000-node stress', async () => {
  const env = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=vidPerf'
  });
  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.textTracks = [];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    runOptionalTimedText(env.sandbox, EXT_DIR);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    const obs = env.getObserver();
    assert.ok(obs && obs.connected, 'Observer must be active');
    env.resetRectCalls();

    // Build 1000 nodes: player chrome controls, comments, and generic cards
    const chromeBar = new env.MockElement('DIV', { className: 'ytp-chrome-bottom' });
    const chromeText = new env.MockText('fuck', chromeBar);
    chromeBar.appendChild(chromeText);
    env.body.appendChild(chromeBar);

    const mutations = [{ type: 'childList', target: env.body, addedNodes: [chromeBar], removedNodes: [] }];
    for (let i = 0; i < 1000; i++) {
      const card = new env.MockElement('DIV', { className: 'feed-item' });
      card.appendChild(new env.MockText(`Clean item number ${i}`, card));
      env.body.appendChild(card);
      mutations.push({ type: 'childList', target: env.body, addedNodes: [card], removedNodes: [] });
    }

    const t0 = performance.now();
    obs.cb(mutations);
    const obsElapsed = performance.now() - t0;

    assert.equal(env.getRectCalls(), 0, 'MutationObserver must perform ZERO getBoundingClientRect() layout calls');
    assert.ok(obsElapsed < 150, `1000-node MutationObserver batch took too long (${obsElapsed.toFixed(1)} ms)`);

    await new Promise(r => setTimeout(r, 40));
    assert.equal(env.getRectCalls(), 0, 'Idle flush of non-subtitle nodes must not call getBoundingClientRect()');
    assert.equal(chromeText.nodeValue, 'fuck', 'NON_SUBTITLE_UI_SELECTORS player controls must be skipped');
  } finally {
    env.cleanup();
  }
});

test('content.js: createTextWalker prunes CODE_CONTAINER_SELECTOR subtrees and pagehide flushes pending counter', async () => {
  const env = createMockDomEnv({
    hostname: 'example.com',
    href: 'https://example.com/post'
  });
  try {
    const codeBox = new env.MockElement('DIV', { className: 'monaco-editor' });
    const codeText = new env.MockText('const s = "fuck";', codeBox);
    codeBox.appendChild(codeText);

    const para = new env.MockElement('P');
    const paraText = new env.MockText('what the fuck', para);
    para.appendChild(paraText);

    env.body.appendChild(codeBox);
    env.body.appendChild(para);

    let rejectedMonacoElement = false;
    const origCreateTreeWalker = env.mockDoc.createTreeWalker;
    env.mockDoc.createTreeWalker = (root, whatToShow, filter) => {
      const tw = origCreateTreeWalker(root, whatToShow, filter);
      if (tw._visited.some(v => v.node === codeBox && v.decision === 2)) {
        rejectedMonacoElement = true;
      }
      return tw;
    };

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    runOptionalTimedText(env.sandbox, EXT_DIR);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 40));

    assert.equal(rejectedMonacoElement, true, 'createTextWalker must FILTER_REJECT CODE_CONTAINER_SELECTOR on element node');
    assert.equal(codeText.nodeValue, 'const s = "fuck";', 'Code editor text must remain untouched');
    assert.equal(paraText.nodeValue, 'what', 'Normal paragraph text must be filtered cleanly without dangling article');

    // pagehide must flush pendingBadgeIncrement immediately (without waiting 500ms!)
    env.mockWindow.dispatchEvent(new Event('pagehide'));
    const incCall = env.runtimeCalls.find(c => c && c.action === 'incrementBlockedCount');
    assert.ok(incCall && incCall.delta >= 1, 'pagehide must flush pending blocked counter immediately');
  } finally {
    env.cleanup();
  }
});

// =========================================================================
// 7. MV3 MAIN-WORLD TIMEDTEXT HOOK + BRIDGE + BACKGROUND TESTS
// =========================================================================

test('mv3 timedtext-hook.js + content.js: fetch & XHR interception, abort, fail-open timeout & channel isolation', async () => {
  const hookPath = path.join(CHROME_DIR, 'timedtext-hook.js');
  assert.ok(fs.existsSync(hookPath), 'profanity-filter-extension/timedtext-hook.js must exist');

  const json3Raw = JSON.stringify({
    events: [{ tStartMs: 2000, dDurationMs: 1500, segs: [{ utf8: 'oh' }, { utf8: ' shit', tOffsetMs: 300 }] }]
  });
  const xmlRaw = '<timedtext><body><p t="3000" d="1200"><s>damn fuck</s></p></body></timedtext>';

  // Lightweight mock XHR implementation wrapped by timedtext-hook.js
  class BaseMockXHR {
    constructor() {
      this.readyState = 0;
      this.status = 0;
      this.responseType = '';
      this._responseText = '';
      this._response = null;
      this._url = '';
      this._aborted = false;
      this._listeners = new Map();
      this.onreadystatechange = null;
      this.onload = null;
      this.onloadend = null;
    }
    get responseText() { return this._responseText; }
    get response() { return this._response; }
    get responseXML() { return null; }
    open(method, url) { this._method = method; this._url = url; this.readyState = 1; }
    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, []);
      this._listeners.get(ev).push(fn);
    }
    removeEventListener(ev, fn) {
      const list = this._listeners.get(ev);
      if (list) this._listeners.set(ev, list.filter(f => f !== fn));
    }
    _emit(type) {
      const prop = this['on' + type];
      if (typeof prop === 'function') prop.call(this, { type, target: this });
      for (const fn of (this._listeners.get(type) || [])) fn.call(this, { type, target: this });
    }
    send() {
      this._timer = setTimeout(() => {
        if (this._aborted) return;
        this.status = 200;
        this.readyState = 4;
        const payload = this._url.includes('fmt=json3') ? json3Raw : xmlRaw;
        if (this.responseType === 'json') {
          this._response = JSON.parse(payload);
        } else if (this.responseType === 'arraybuffer') {
          this._response = new TextEncoder().encode(payload).buffer;
        } else if (this.responseType === 'document') {
          this._response = { parsedText: payload, nodeType: 9 };
        } else {
          this._responseText = payload;
          this._response = payload;
        }
        this._emit('readystatechange');
        this._emit('load');
        this._emit('loadend');
      }, this._delayMs || 5);
    }
    abort() {
      this._aborted = true;
      clearTimeout(this._timer);
      this.readyState = 0;
    }
  }

  const env = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=mv3Vid',
    fetchImpl: async () => new Response(json3Raw, {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    }),
    xhrFactory: BaseMockXHR
  });

  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 2.35;
    video.playbackRate = 1;
    video.textTracks = [];
    env.body.appendChild(video);

    // Load content.js stack FIRST (document_start), then MAIN-world timedtext-hook.js (or vice versa)
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'rules.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'timedtext.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'content.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(hookPath, 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    // 1. Fetch interception cleans json3 & activates Tier 1 Turbo in content.js
    const fRes = await env.sandbox.window.fetch('https://www.youtube.com/api/timedtext?v=mv3Vid&lang=en&fmt=json3');
    const fText = await fRes.text();
    assert.ok(!fText.includes('shit'), 'MV3 fetch hook must clean timedtext response');
    assert.equal(video.muted, true, 'MV3 bridge schedule must mute video at profanity timestamp');
    const stats = await env.emitRuntimeMessage({ action: 'getPageStats' });
    assert.equal(stats.turboActive, true, 'MV3 must report turboActive=true once schedule lands');
    const prevCount = stats.count;

    // 2. Forged page-script postMessage/CustomEvent MUST NOT spoof schedules or inflate count
    env.mockWindow.postMessage({
      action: 'cleanwebTimedTextSchedule',
      schedule: { videoId: 'mv3Vid', scheduleKey: 'forged', baseIntervals: [[0, 99999]], intervals: [[0, 99999]], blockedCount: 99 }
    }, '*');
    await new Promise(r => setTimeout(r, 10));
    const statsAfterForge = await env.emitRuntimeMessage({ action: 'getPageStats' });
    assert.equal(statsAfterForge.count, prevCount, 'Forged page message must not spoof blockedCount');

    // 3. XHR interception across responseTypes: '', 'text', 'json', 'arraybuffer', 'document'
    const runXhr = (url, responseType) => new Promise((resolve, reject) => {
      const xhr = new env.sandbox.window.XMLHttpRequest();
      xhr.open('GET', url);
      xhr.responseType = responseType;
      xhr.onload = () => resolve(xhr);
      xhr.onerror = reject;
      xhr.send();
    });

    const xhrDefault = await runXhr('https://www.youtube.com/api/timedtext?v=mv3Vid&lang=en&fmt=json3', '');
    assert.ok(!xhrDefault.responseText.includes('shit'));

    const xhrText = await runXhr('https://www.youtube.com/api/timedtext?v=mv3Vid&lang=en&fmt=srv3', 'text');
    assert.ok(!xhrText.responseText.includes('fuck'));

    const xhrJson = await runXhr('https://www.youtube.com/api/timedtext?v=mv3Vid&lang=en&fmt=json3', 'json');
    assert.ok(!JSON.stringify(xhrJson.response).includes('shit'));

    const xhrBuf = await runXhr('https://www.youtube.com/api/timedtext?v=mv3Vid&lang=en&fmt=json3', 'arraybuffer');
    assert.ok(xhrBuf.response instanceof ArrayBuffer);
    assert.ok(!new TextDecoder().decode(xhrBuf.response).includes('shit'));

    const xhrDoc = await runXhr('https://www.youtube.com/api/timedtext?v=mv3Vid&lang=en&fmt=srv3', 'document');
    assert.ok(xhrDoc.response && !JSON.stringify(xhrDoc.response).includes('fuck'));

    // 4. XHR abort() cleanup cancels pending bridge work without firing load
    await new Promise((resolve) => {
      const xhr = new env.sandbox.window.XMLHttpRequest();
      let loadFired = false;
      xhr._delayMs = 30;
      xhr.open('GET', 'https://www.youtube.com/api/timedtext?v=mv3Vid&lang=en&fmt=json3');
      xhr.onload = () => { loadFired = true; };
      xhr.send();
      setTimeout(() => xhr.abort(), 5);
      setTimeout(() => {
        assert.equal(loadFired, false, 'Aborted XHR must not fire load after abort()');
        resolve();
      }, 60);
    });
  } finally {
    env.cleanup();
  }

  // 5. Fail-open 1500 ms timeout when bridge does not respond
  const orphanEnv = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=vidTimeout',
    fetchImpl: async () => new Response(json3Raw, { status: 200 })
  });
  try {
    vm.runInContext(fs.readFileSync(hookPath, 'utf8'), orphanEnv.sandbox);
    const t0 = performance.now();
    const res = await orphanEnv.sandbox.window.fetch('https://www.youtube.com/api/timedtext?v=vidTimeout&lang=en&fmt=json3');
    const elapsed = performance.now() - t0;
    const text = await res.text();
    assert.equal(text, json3Raw, 'Timed-out bridge must fail-open with original unmodified payload');
    assert.ok(elapsed >= 1400 && elapsed < 2600, `Fail-open timeout expected ~1500ms, got ${elapsed.toFixed(0)}ms`);
  } finally {
    orphanEnv.cleanup();
  }
});

// =========================================================================
// 8. STATIC SECURITY / PARITY / TRADEMARK / I18N / MANIFEST CHECKS (R3 & R4)
// =========================================================================

test('static checks: MV2 & MV3 manifests valid, zero CSP hazards, zero Mozilla/Firefox trademarks', () => {
  const mv2 = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8'));
  assert.equal(mv2.manifest_version, 2);
  assert.equal(mv2.browser_specific_settings.gecko.strict_min_version, '140.0');
  assert.deepEqual(mv2.browser_specific_settings.gecko.data_collection_permissions.required, ['none']);
  assert.equal(mv2.browser_specific_settings.gecko_android.strict_min_version, '142.0');

  // timedtext.js must load before background.js AND before content.js in MV2
  const bgScripts = mv2.background.scripts;
  assert.ok(bgScripts.includes('timedtext.js'), 'MV2 background.scripts must include timedtext.js');
  assert.ok(bgScripts.indexOf('timedtext.js') < bgScripts.indexOf('background.js'), 'timedtext.js must precede background.js');
  const mv2CsJs = mv2.content_scripts[0].js;
  assert.ok(mv2CsJs.includes('timedtext.js'), 'MV2 content_scripts must include timedtext.js');
  assert.ok(mv2CsJs.indexOf('timedtext.js') < mv2CsJs.indexOf('content.js'), 'MV2 timedtext.js must precede content.js');

  const mv2Refs = [
    ...mv2.background.scripts,
    ...mv2.content_scripts[0].js,
    mv2.browser_action.default_popup,
    mv2.options_ui.page,
    ...Object.values(mv2.icons),
    ...Object.values(mv2.browser_action.default_icon)
  ];
  for (const rel of mv2Refs) {
    assert.ok(fs.existsSync(path.join(EXT_DIR, rel)), `Missing MV2 referenced file: ${rel}`);
  }

  // MV3 manifest & Chrome Web Store compliance checks
  const mv3 = JSON.parse(fs.readFileSync(path.join(CHROME_DIR, 'manifest.json'), 'utf8'));
  assert.equal(mv3.manifest_version, 3);
  assert.equal('options_page' in mv3, false, 'MV3 manifest must NOT have redundant options_page');
  assert.equal(mv3.options_ui && mv3.options_ui.open_in_tab, true, 'MV3 must retain options_ui.open_in_tab');
  assert.equal(mv3.default_locale, 'en', 'MV3 must declare default_locale="en"');
  assert.ok(!mv3.host_permissions.includes('<all_urls>'), 'MV3 host_permissions must stay narrowly scoped (no <all_urls>)');
  for (const loc of ['en', 'tr', 'de']) {
    const locFile = path.join(CHROME_DIR, '_locales', loc, 'messages.json');
    assert.ok(fs.existsSync(locFile), `Missing MV3 locale file: ${locFile}`);
    const msgs = JSON.parse(fs.readFileSync(locFile, 'utf8'));
    assert.ok(msgs.extName && msgs.extName.message.length > 0 && msgs.extName.message.length <= 45, `CWS extName length invalid for ${loc}`);
    assert.ok(msgs.extDescription && msgs.extDescription.message.length > 0 && msgs.extDescription.message.length <= 132, `CWS extDescription > 132 chars for ${loc}: ${msgs.extDescription && msgs.extDescription.message.length}`);
  }

  const mainCs = mv3.content_scripts.find(cs => cs.js && cs.js.includes('content.js'));
  assert.ok(mainCs, 'MV3 must register content.js');
  assert.ok(mainCs.js.includes('timedtext.js'), 'MV3 content_scripts must include timedtext.js');
  assert.ok(mainCs.js.indexOf('timedtext.js') < mainCs.js.indexOf('content.js'), 'MV3 timedtext.js must precede content.js');

  const hookCs = mv3.content_scripts.find(cs => cs.js && cs.js.includes('timedtext-hook.js'));
  assert.ok(hookCs, 'MV3 must register timedtext-hook.js');
  assert.equal(hookCs.world, 'MAIN');
  assert.equal(hookCs.run_at, 'document_start');
  assert.equal(hookCs.all_frames, true);
  assert.ok(hookCs.matches.some(m => m.includes('youtube.com')) && hookCs.matches.some(m => m.includes('youtube-nocookie.com')));

  // CSP / Linter / Trademark scan across BOTH extension directories (excluding tests/)
  const trademarkHits = [];
  const trademarkRe = /mozilla|firefox/i;
  for (const dir of [EXT_DIR, CHROME_DIR]) {
    const walk = (cur) => {
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'tests') continue;
          walk(full);
          continue;
        }
        if (!/\.(json|html|js|css)$/.test(entry.name)) continue;
        const src = fs.readFileSync(full, 'utf8');
        const m = trademarkRe.exec(src);
        if (m) trademarkHits.push(`${path.relative(path.dirname(EXT_DIR), full)} -> ${m[0]}`);

        if (/\.(js|html)$/.test(entry.name)) {
          assert.ok(!/\.innerHTML\s*=/.test(src), `Forbidden innerHTML assignment in ${full}`);
          assert.ok(!/\.outerHTML\s*=/.test(src), `Forbidden outerHTML assignment in ${full}`);
          assert.ok(!/\bdocument\.write\s*\(/.test(src), `Forbidden document.write in ${full}`);
          assert.ok(!/\beval\s*\(/.test(src), `Forbidden eval() in ${full}`);
          assert.ok(!/\bnew\s+Function\s*\(/.test(src), `Forbidden new Function in ${full}`);
          if (entry.name.endsWith('.html')) {
            assert.ok(!/\son[a-z]+\s*=/i.test(src), `Forbidden inline event handler in ${full}`);
            assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/i.test(src), `Forbidden inline script in ${full}`);
          }
        }
      }
    };
    walk(dir);
  }
  assert.deepEqual(trademarkHits, [], `Forbidden Mozilla/Firefox trademark hits: ${trademarkHits.join(', ')}`);
});

test('i18n.js: 100% TR/EN/DE key parity, all HTML data-i18n* attributes resolve, zero hardcoded aria-labels', () => {
  const { TRANSLATIONS } = require(path.join(EXT_DIR, 'i18n.js'));
  const trKeys = Object.keys(TRANSLATIONS.tr).sort();
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const deKeys = Object.keys(TRANSLATIONS.de).sort();
  assert.deepEqual(trKeys, enKeys, 'TR and EN translation keys must match 100%');
  assert.deepEqual(trKeys, deKeys, 'TR and DE translation keys must match 100%');

  for (const htmlFile of ['popup.html', 'options.html']) {
    const html = fs.readFileSync(path.join(EXT_DIR, htmlFile), 'utf8');
    const regex = /\bdata-i18n(?:-(?:title|placeholder|aria-label))?="([^"]+)"/g;
    let m;
    while ((m = regex.exec(html)) !== null) {
      const key = m[1];
      assert.ok(Object.prototype.hasOwnProperty.call(TRANSLATIONS.tr, key), `Missing TR key "${key}" referenced in ${htmlFile}`);
      assert.ok(Object.prototype.hasOwnProperty.call(TRANSLATIONS.en, key), `Missing EN key "${key}" referenced in ${htmlFile}`);
      assert.ok(Object.prototype.hasOwnProperty.call(TRANSLATIONS.de, key), `Missing DE key "${key}" referenced in ${htmlFile}`);
    }

    // Every element carrying aria-label="..." must also carry data-i18n-aria-label or data-i18n-title
    const tagRe = /<[^>]*\baria-label="[^"]*"[^>]*>/g;
    let tm;
    while ((tm = tagRe.exec(html)) !== null) {
      assert.ok(
        /\bdata-i18n-(?:aria-label|title)="[^"]+"/.test(tm[0]),
        `Hardcoded non-localized aria-label in ${htmlFile}: ${tm[0]}`
      );
    }
  }
});

test('parity & MV3 service worker: SHA-256 byte-for-byte shared file parity, turboActive & serialized counter', async () => {
  const sharedFiles = [
    'shared.js', 'rules.js', 'timedtext.js', 'content.js',
    'm3-tokens.css', 'i18n.js',
    'popup.html', 'popup.css', 'popup.js',
    'options.html', 'options.css', 'options.js',
    'icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png'
  ];

  const sha256 = (filePath) => crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  for (const rel of sharedFiles) {
    const p1 = path.join(EXT_DIR, rel);
    const p2 = path.join(CHROME_DIR, rel);
    assert.ok(fs.existsSync(p1), `Missing cleanweb-firefox/${rel}`);
    assert.ok(fs.existsSync(p2), `Missing profanity-filter-extension/${rel}`);
    assert.equal(sha256(p1), sha256(p2), `SHA-256 parity mismatch on shared file: ${rel}`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(CHROME_DIR, 'manifest.json'), 'utf8'));
  const refs = [
    manifest.background.service_worker,
    ...manifest.content_scripts.flatMap(cs => cs.js || []),
    manifest.action.default_popup,
    manifest.options_ui.page,
    ...Object.values(manifest.icons)
  ];
  for (const rel of refs) {
    assert.ok(fs.existsSync(path.join(CHROME_DIR, rel)), `Missing Chrome file: ${rel}`);
  }

  // Test serialized MV3 background counter & turboActive status
  let onMessageCb = null;
  let onTabRemovedCb = null;
  let total = 0;
  const mockChrome = {
    runtime: {
      lastError: null,
      onMessage: { addListener(fn) { onMessageCb = fn; } }
    },
    storage: {
      local: {
        get(keys, cb) {
          const snap = total;
          setTimeout(() => cb({ totalBlockedCount: snap }), 5);
        },
        set(items, cb) {
          total = items.totalBlockedCount;
          setTimeout(() => cb(), 5);
        }
      },
      onChanged: { addListener() {} }
    },
    tabs: {
      update(id, props, cb) { cb({ id }); },
      onRemoved: { addListener(fn) { onTabRemovedCb = fn; } }
    }
  };

  const sandbox = {
    chrome: mockChrome,
    importScripts(rel) {
      vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, rel), 'utf8'), sandbox);
    },
    Promise, Number, Math, Object, Array, Set, Map, Date, setTimeout, clearTimeout, console
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'background.js'), 'utf8'), sandbox);

  const calls = [1, 2, 3, 4, 5].map(delta => new Promise(resolve => {
    onMessageCb({ action: 'incrementBlockedCount', delta }, { tab: { id: 1 } }, resolve);
  }));
  await Promise.all(calls);
  assert.equal(total, 15, 'Serialized MV3 counter must not lose concurrent increments');

  // Verify MV3 turboActive tracking via cleanwebTimedTextSchedule & getTabTurboStatus
  const beforeTurbo = await new Promise(r => onMessageCb({ action: 'getTabTurboStatus', tabId: 77 }, { tab: { id: 77 } }, r));
  assert.equal(beforeTurbo.turboActive, false);

  await new Promise(r => onMessageCb({
    action: 'cleanwebTimedTextSchedule',
    schedule: { videoId: 'v1', baseIntervals: [[1000, 1500]], intervals: [[1000, 1500]] }
  }, { tab: { id: 77 } }, r));
  const afterTurbo = await new Promise(r => onMessageCb({ action: 'getTabTurboStatus', tabId: 77 }, { tab: { id: 77 } }, r));
  assert.equal(afterTurbo.turboActive, true, 'MV3 background must report turboActive=true for active tab schedule');

  if (onTabRemovedCb) {
    onTabRemovedCb(77);
    const afterClose = await new Promise(r => onMessageCb({ action: 'getTabTurboStatus', tabId: 77 }, { tab: { id: 77 } }, r));
    assert.equal(afterClose.turboActive, false, 'MV3 tab turbo status must clear on tab close');
  }
});

// =========================================================================
// 9. REGRESSION TESTS (TAB CLEANUP, BRIDGE LOCK, XHR GUARD, RULES, TIMEDTEXT)
// =========================================================================

test('regression: MV2 & MV3 background tabs.onUpdated clears stale turboActive and MV2 handles null schedule + SPA off /watch', async () => {
  // 1. MV2 background.js: tabs.onUpdated + cleanwebTimedTextSchedule({ schedule: null })
  let mv2MsgCb = null;
  let mv2UpdatedCb = null;
  const mv2Browser = {
    runtime: {
      id: 'cleanweb-v3',
      onMessage: { addListener(fn) { mv2MsgCb = fn; } }
    },
    storage: {
      local: {
        async get() { return { enabled: true }; },
        async set() {}
      },
      onChanged: { addListener() {} }
    },
    tabs: {
      async sendMessage() { return { ok: true }; },
      onRemoved: { addListener() {} },
      onUpdated: { addListener(fn) { mv2UpdatedCb = fn; } }
    },
    webRequest: { onBeforeRequest: { addListener() {} } }
  };
  const mv2Sandbox = {
    browser: mv2Browser,
    URL, TextDecoder, TextEncoder, Uint8Array, setTimeout, clearTimeout,
    Date, Math, Number, Array, Map, Set, Promise, Object, JSON, Error, RegExp, console
  };
  mv2Sandbox.globalThis = mv2Sandbox;
  vm.createContext(mv2Sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), mv2Sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), mv2Sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'timedtext.js'), 'utf8'), mv2Sandbox);
  vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'background.js'), 'utf8'), mv2Sandbox);

  await mv2MsgCb({
    action: 'cleanwebTimedTextSchedule',
    schedule: { videoId: 'v1', baseIntervals: [[1000, 1500]], intervals: [[1000, 1500]] }
  }, { tab: { id: 10 } });
  assert.equal((await mv2MsgCb({ action: 'getTabTurboStatus', tabId: 10 }, {})).turboActive, true);

  assert.equal(typeof mv2UpdatedCb, 'function', 'MV2 must listen to tabs.onUpdated');
  mv2UpdatedCb(10, { url: 'https://www.youtube.com/' });
  assert.equal((await mv2MsgCb({ action: 'getTabTurboStatus', tabId: 10 }, {})).turboActive, false, 'MV2 YouTube home nav must clear turboActive');

  await mv2MsgCb({
    action: 'cleanwebTimedTextSchedule',
    schedule: { videoId: 'v2', baseIntervals: [[1000, 1500]], intervals: [[1000, 1500]] }
  }, { tab: { id: 10 } });
  mv2UpdatedCb(10, { url: 'https://github.com/' });
  assert.equal((await mv2MsgCb({ action: 'getTabTurboStatus', tabId: 10 }, {})).turboActive, false, 'MV2 non-YT nav must clear turboActive');

  await mv2MsgCb({
    action: 'cleanwebTimedTextSchedule',
    schedule: { videoId: 'v3', baseIntervals: [[1000, 1500]], intervals: [[1000, 1500]] }
  }, { tab: { id: 10 } });
  await mv2MsgCb({ action: 'cleanwebTimedTextSchedule', schedule: null }, { tab: { id: 10 } });
  assert.equal((await mv2MsgCb({ action: 'getTabTurboStatus', tabId: 10 }, {})).turboActive, false, 'MV2 schedule: null must clear tab schedule');

  // 2. MV3 background.js: tabs.onUpdated clears stale turboActive
  let mv3MsgCb = null;
  let mv3UpdatedCb = null;
  const mv3Chrome = {
    runtime: { lastError: null, onMessage: { addListener(fn) { mv3MsgCb = fn; } } },
    storage: { local: { get(_k, cb) { cb({}); }, set(_i, cb) { cb(); } }, onChanged: { addListener() {} } },
    tabs: {
      update(_id, _p, cb) { cb({}); },
      onRemoved: { addListener() {} },
      onUpdated: { addListener(fn) { mv3UpdatedCb = fn; } }
    }
  };
  const mv3Sandbox = {
    chrome: mv3Chrome,
    importScripts(rel) { vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, rel), 'utf8'), mv3Sandbox); },
    Promise, Number, Math, Object, Array, Set, Map, Date, setTimeout, clearTimeout, console
  };
  mv3Sandbox.globalThis = mv3Sandbox;
  vm.createContext(mv3Sandbox);
  vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'background.js'), 'utf8'), mv3Sandbox);

  await new Promise(r => mv3MsgCb({
    action: 'cleanwebTimedTextSchedule',
    schedule: { videoId: 'mv3a', baseIntervals: [[1000, 1500]], intervals: [[1000, 1500]] }
  }, { tab: { id: 88 } }, r));
  assert.equal((await new Promise(r => mv3MsgCb({ action: 'getTabTurboStatus', tabId: 88 }, {}, r))).turboActive, true);

  assert.equal(typeof mv3UpdatedCb, 'function', 'MV3 must listen to tabs.onUpdated');
  mv3UpdatedCb(88, { url: 'https://www.youtube.com/' });
  assert.equal((await new Promise(r => mv3MsgCb({ action: 'getTabTurboStatus', tabId: 88 }, {}, r))).turboActive, false, 'MV3 YT Home nav must clear turboActive');

  await new Promise(r => mv3MsgCb({
    action: 'cleanwebTimedTextSchedule',
    schedule: { videoId: 'mv3b', baseIntervals: [[1000, 1500]], intervals: [[1000, 1500]] }
  }, { tab: { id: 88 } }, r));
  mv3UpdatedCb(88, { url: 'https://github.com/' });
  assert.equal((await new Promise(r => mv3MsgCb({ action: 'getTabTurboStatus', tabId: 88 }, {}, r))).turboActive, false, 'MV3 non-YT nav must clear turboActive');

  // 3. MV2 content.js mode (CleanWebTimedText === undefined) SPA nav clears turboActive
  const env = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=mv2Spa'
  });
  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 2.2;
    video.playbackRate = 1;
    video.textTracks = [];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    assert.equal(typeof env.sandbox.CleanWebTimedText, 'undefined');
    await new Promise(r => setTimeout(r, 25));

    await env.emitRuntimeMessage({
      action: 'cleanwebTimedTextSchedule',
      schedule: { videoId: 'mv2Spa', scheduleKey: 'mv2Spa|en|json3', baseIntervals: [[2000, 2600]], intervals: [[2000, 2600]], blockedCount: 1 }
    });
    assert.equal(video.muted, true);
    assert.equal((await env.emitRuntimeMessage({ action: 'getPageStats' })).turboActive, true);

    env.mockWindow.history.pushState({}, '', 'https://www.youtube.com/');
    env.mockWindow.dispatchEvent(new Event('yt-navigate-finish'));
    await new Promise(r => setTimeout(r, 15));

    assert.equal((await env.emitRuntimeMessage({ action: 'getPageStats' })).turboActive, false);
    assert.equal(video.muted, false);
  } finally {
    env.cleanup();
  }
});

test('regression: MV3 MessageChannel hijack lock, non-200 XHR status guard, and pre-open addEventListener', async () => {
  const hookPath = path.join(CHROME_DIR, 'timedtext-hook.js');
  const json3Raw = JSON.stringify({
    events: [{ tStartMs: 2000, dDurationMs: 1500, segs: [{ utf8: 'oh' }, { utf8: ' shit', tOffsetMs: 300 }] }]
  });

  class StatusMockXHR {
    constructor() {
      this.readyState = 0;
      this.status = 0;
      this.statusText = '';
      this.responseType = '';
      this._responseText = '';
      this._response = null;
      this._url = '';
      this._listeners = new Map();
      this.onreadystatechange = null;
      this.onload = null;
      this.onloadend = null;
    }
    get responseText() { return this._responseText; }
    get response() { return this._response; }
    get responseXML() { return null; }
    open(method, url) { this._method = method; this._url = url; this.readyState = 1; }
    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, []);
      this._listeners.get(ev).push(fn);
    }
    removeEventListener(ev, fn) {
      const list = this._listeners.get(ev);
      if (list) this._listeners.set(ev, list.filter(f => f !== fn));
    }
    _emit(type) {
      const prop = this['on' + type];
      if (typeof prop === 'function') prop.call(this, { type, target: this });
      for (const fn of (this._listeners.get(type) || [])) fn.call(this, { type, target: this });
    }
    send() {
      setTimeout(() => {
        const is404 = this._url.includes('fail404=1');
        this.status = is404 ? 404 : 200;
        this.statusText = is404 ? 'Not Found' : 'OK';
        this.readyState = 4;
        const payload = is404 ? '<html><body>404 Not Found</body></html>' : json3Raw;
        this._responseText = payload;
        this._response = payload;
        this._emit('readystatechange');
        this._emit('load');
        this._emit('loadend');
      }, 5);
    }
    abort() {}
  }

  const env = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=mv3Reg',
    fetchImpl: async () => new Response(json3Raw, {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    }),
    xhrFactory: StatusMockXHR
  });

  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 2.35;
    video.playbackRate = 1;
    video.textTracks = [];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'rules.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'timedtext.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'content.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(hookPath, 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    // 1. Handshake completed; hostile __cleanweb_hook_ready__ must NOT transfer a new port
    const interceptedPorts = [];
    env.mockWindow.addEventListener('message', (ev) => {
      if (ev && ev.data && ev.data.type === '__cleanweb_port__' && ev.ports && ev.ports.length) {
        interceptedPorts.push(ev.ports[0]);
      }
    });
    env.mockWindow.dispatchEvent(new Event('__cleanweb_hook_ready__'));
    await new Promise(r => setTimeout(r, 15));
    assert.equal(interceptedPorts.length, 0, 'Hostile __cleanweb_hook_ready__ must NOT leak or replace MessageChannel port');

    // Original bridge still works via fetch
    const fRes = await env.sandbox.window.fetch('https://www.youtube.com/api/timedtext?v=mv3Reg&lang=en&fmt=json3');
    assert.ok(!(await fRes.text()).includes('shit'));
    assert.equal(video.muted, true);

    // 2. Non-200 (404) XHR response must NOT overwrite active Tier-1 mute schedule
    await new Promise((resolve) => {
      const xhr404 = new env.sandbox.window.XMLHttpRequest();
      xhr404.open('GET', 'https://www.youtube.com/api/timedtext?v=mv3Reg&lang=en&fmt=json3&fail404=1');
      xhr404.onload = () => {
        assert.equal(xhr404.status, 404);
        assert.equal(xhr404.responseText, '<html><body>404 Not Found</body></html>');
        resolve();
      };
      xhr404.send();
    });
    assert.equal(video.muted, true, '404 XHR response must not clear active Tier-1 mute state');
    assert.equal((await env.emitRuntimeMessage({ action: 'getPageStats' })).turboActive, true);

    // 3. Pre-open addEventListener('load'/'readystatechange') waits for bridge and receives filtered text
    await new Promise((resolve) => {
      const xhrPre = new env.sandbox.window.XMLHttpRequest();
      let sawReadyState4 = false;
      xhrPre.addEventListener('readystatechange', () => {
        if (xhrPre.readyState === 4) {
          sawReadyState4 = true;
          assert.ok(!xhrPre.responseText.includes('shit'), 'Pre-open readystatechange listener must see filtered text');
        }
      });
      xhrPre.addEventListener('load', () => {
        assert.equal(sawReadyState4, true);
        assert.ok(!xhrPre.responseText.includes('shit'), 'Pre-open load listener must see filtered text');
        resolve();
      });
      xhrPre.open('GET', 'https://www.youtube.com/api/timedtext?v=mv3Reg&lang=en&fmt=json3');
      xhrPre.send();
    });
  } finally {
    env.cleanup();
  }
});

test('regression: rules.js dotted/joiner/accented FN catches & URL query/hash, DE ASS, TR kaşar, fickler FP guards', () => {
  const mustCatch = [
    'f.u.c.k',
    'f.u.c.k.i.n.g',
    's.h.i.t',
    'b.i.t.c.h',
    'c.o.c.k',
    'd.i.c.k',
    'a.s.s.h.o.l.e',
    'f\u2060u\u2060c\u2060k',
    'f\u0301u\u0301c\u0301k',
    's.k.m',
    'You are an ASS',
    'Verpiss dich!',
    'So ein Dreckssack'
  ];
  for (const s of mustCatch) {
    assert.ok(Rules.findProfanityMatches(s).length >= 1, `Missed regression FN: ${JSON.stringify(s)}`);
  }

  const mustStayClean = [
    ['example.com?q=fuck', undefined],
    ['example.com#siktir', undefined],
    ['ASS 100 mg Tabletten', undefined],
    ['ASS 100 mg Tabletten', { pageLang: 'de' }],
    ['ASS', { pageLang: 'de' }],
    ['kaşar eridi', { pageLang: 'tr' }],
    ['kaşar eriyor', { pageLang: 'tr' }],
    ['fırında kaşar', { pageLang: 'tr' }],
    ['ızgara kaşar', { pageLang: 'tr' }],
    ['Izgara kaşar ve domates çorbası', { pageLang: 'tr' }],
    ['Package @org/dick-parser installed', undefined],
    ['fickler', undefined],
    ['ficklest', undefined]
  ];
  for (const [text, ctx] of mustStayClean) {
    assert.deepEqual(Rules.findProfanityMatches(text, ctx), [], `Regression FP on: ${JSON.stringify(text)}`);
  }
});

test('regression: timedtext.js json3 skips wWinId window-init events for duration clamping and handles empty/malformed payloads safely', () => {
  const TimedText = loadTimedTextModule();

  // wWinId event at 1020ms between missing-duration cue (1000ms) and next segs cue (3000ms)
  const payload = JSON.stringify({
    events: [
      { tStartMs: 1000, segs: [{ utf8: 'fuck' }] },
      { tStartMs: 1020, id: 1, wWinId: 1 },
      { tStartMs: 3000, dDurationMs: 1000, segs: [{ utf8: 'clean' }] }
    ]
  });
  const res = TimedText.processJson3Payload(payload, 'en', { filterMode: 'remove', unmuteDelay: 0 });
  assert.equal(res.blockedCount, 1);
  assert.deepEqual(res.baseIntervals, [[920, 3000]], 'Must clamp missing duration to next segs cue (3000ms), not wWinId event (1020ms)');

  // Whitespace-only, malformed JSON, and missing-events JSON must never throw SyntaxError and must return format: 'unknown'
  assert.doesNotThrow(() => {
    const emptyRes = TimedText.processTimedTextPayload('   ', 'https://www.youtube.com/api/timedtext?v=vid1&fmt=json3', { filterMode: 'remove' });
    assert.equal(emptyRes.format, 'unknown');
    assert.equal(emptyRes.blockedCount, 0);
    assert.deepEqual(emptyRes.baseIntervals, []);

    const badRes = TimedText.processTimedTextPayload('{broken', 'https://www.youtube.com/api/timedtext?v=vid1&fmt=json3', { filterMode: 'remove' });
    assert.equal(badRes.format, 'unknown');
    assert.equal(badRes.blockedCount, 0);
    assert.deepEqual(badRes.baseIntervals, []);
    assert.equal(badRes.modifiedText, '{broken');

    const noEventsRes = TimedText.processTimedTextPayload('{"ok":true}', 'https://www.youtube.com/api/timedtext?v=vid1&fmt=json3', { filterMode: 'remove' });
    assert.equal(noEventsRes.format, 'unknown');
    assert.equal(noEventsRes.blockedCount, 0);
    assert.deepEqual(noEventsRes.baseIntervals, []);
    assert.equal(noEventsRes.modifiedText, '{"ok":true}');
  });
});

// =========================================================================
// 10. EXPERIMENTAL SUB-CUE WORD-TIME MUTING TESTS (v3.2 / v2.2)
// =========================================================================

test('shared.js: parseExpBufferMs preserves 0, clamps 0..1000, and normalizeSettings keeps experimental options', () => {
  assert.equal(Shared.parseExpBufferMs(0, 250), 0);
  assert.equal(Shared.parseExpBufferMs('0', 250), 0);
  assert.equal(Shared.parseExpBufferMs(250, 250), 250);
  assert.equal(Shared.parseExpBufferMs(1000, 250), 1000);
  assert.equal(Shared.parseExpBufferMs(2500, 250), 1000);
  assert.equal(Shared.parseExpBufferMs(-100, 250), 0);
  assert.equal(Shared.parseExpBufferMs(undefined, 250), 250);
  assert.equal(Shared.parseExpBufferMs('', 250), 250);
  assert.equal(Shared.parseExpBufferMs('abc', 300), 300);

  const s = Shared.normalizeSettings({
    experimentalWordTiming: true,
    expBeforeMs: 0,
    expAfterMs: 425
  });
  assert.equal(s.experimentalWordTiming, true);
  assert.equal(s.expBeforeMs, 0);
  assert.equal(s.expAfterMs, 425);

  const defaults = Shared.normalizeSettings({});
  assert.equal(defaults.experimentalWordTiming, false);
  assert.equal(defaults.expBeforeMs, 250);
  assert.equal(defaults.expAfterMs, 250);
});

test('timedtext.js: experimental word-time estimation on 8s cue, punctuation pauses, Before/After buffers, and payload formats', () => {
  const TimedText = loadTimedTextModule();

  // 1. User's exact 8s cue structure (00:30 - 00:38 -> 30000..38000 ms)
  const sampleText = 'abcdef ghedjdfdf sadljsfdfetmgs   kasmdaskdnmasdkasd cussword kajsdaskndadk kjasdkjaskjd.';
  const idx = sampleText.indexOf('cussword');
  const spans = TimedText.estimateWordSpansInCue(sampleText, 30000, 38000, [
    { word: 'cussword', startIndex: idx, endIndex: idx + 'cussword'.length }
  ]);
  assert.equal(spans.length, 1);
  const [estStart, estEnd] = spans[0];
  // Must land in the second half of the 8s cue (~34.5s - 35.8s), NOT mute all 8 seconds
  assert.ok(estStart >= 34000 && estStart <= 35500, `Expected estStart in 34000..35500ms, got ${estStart}`);
  assert.ok(estEnd >= estStart + 500 && estEnd <= 36500, `Expected estEnd in ${estStart + 500}..36500ms, got ${estEnd}`);
  assert.ok((estEnd - estStart) < 2000, `Word span must be much shorter than 8000ms cue, got ${estEnd - estStart}ms`);

  // 2. Exact Before/After buffer semantics:
  // Before=0, After=0 -> raw span only
  assert.deepEqual(TimedText.applyExperimentalBuffers(spans, 0, 0), [[estStart, estEnd]]);
  // Before=300, After=150 -> starts 300ms earlier, ends 150ms later
  assert.deepEqual(TimedText.applyExperimentalBuffers(spans, 300, 150), [[estStart - 300, estEnd + 150]]);
  // Clamp at 0ms when near video start
  assert.deepEqual(TimedText.applyExperimentalBuffers([[100, 400]], 500, 200), [[0, 600]]);

  // 3. Punctuation pause weighting vs trailing end-of-cue period
  const lateCue = 'Wait... really? Fuck!';
  const earlyCue = 'Fuck! Wait... really?';
  const lateM = Rules.findProfanityMatches(lateCue);
  const earlyM = Rules.findProfanityMatches(earlyCue);
  const lateSpan = TimedText.estimateWordSpansInCue(lateCue, 10000, 14000, lateM)[0];
  const earlySpan = TimedText.estimateWordSpansInCue(earlyCue, 10000, 14000, earlyM)[0];
  assert.ok(lateSpan[0] > 12000, `Mid-cue pauses must push late profanity past midpoint (got ${lateSpan[0]})`);
  assert.ok(earlySpan[1] < 12000, `Early profanity before pauses must end before midpoint (got ${earlySpan[1]})`);

  // Short cue trailing period should NOT starve the final word's duration
  const shortCue = 'Oh shit.';
  const shortSpan = TimedText.estimateWordSpansInCue(shortCue, 10000, 12000, Rules.findProfanityMatches(shortCue))[0];
  assert.ok(shortSpan[1] >= 11650, `Trailing period on short cue must not prematurely cut off final word (got end=${shortSpan[1]})`);

  // 4. Manual json3 (no tOffsetMs), classic XML <text>, and WebVTT without <c> all populate wordTimeSpans
  const manualCueLine = 'abcdef ghedjdfdf sadljsfdfetmgs   kasmdaskdnmasdkasd fuck kajsdaskndadk kjasdkjaskjd.';
  const json3Manual = JSON.stringify({
    events: [{ tStartMs: 30000, dDurationMs: 8000, segs: [{ utf8: manualCueLine }] }]
  });
  const stdRes = TimedText.processJson3Payload(json3Manual, 'en', {
    filterMode: 'remove', unmuteDelay: 0, experimentalWordTiming: false
  });
  assert.deepEqual(stdRes.intervals, [[29920, 38000]], 'Standard mode keeps full manual cue interval');
  assert.equal(stdRes.wordTimeSpans.length, 1);

  const expRes = TimedText.processJson3Payload(json3Manual, 'en', {
    filterMode: 'remove', unmuteDelay: 0, experimentalWordTiming: true, expBeforeMs: 250, expAfterMs: 250
  });
  assert.equal(expRes.intervals.length, 1);
  assert.ok(expRes.intervals[0][0] > 33500 && expRes.intervals[0][1] < 36500, `Expected sub-cue interval, got ${JSON.stringify(expRes.intervals)}`);

  // Dynamic switching via resolveEffectiveIntervals without re-parsing
  const switchedToExp = TimedText.resolveEffectiveIntervals(stdRes, {
    unmuteDelay: 0, experimentalWordTiming: true, expBeforeMs: 100, expAfterMs: 200
  });
  assert.equal(switchedToExp[0][0], stdRes.wordTimeSpans[0][0] - 100);
  assert.equal(switchedToExp[0][1], stdRes.wordTimeSpans[0][1] + 200);

  // Classic XML <text>
  const xmlPayload = `<transcript><text start="30.0" dur="8.0">${manualCueLine}</text></transcript>`;
  const xmlExp = TimedText.processXmlPayload(xmlPayload, 'en', {
    filterMode: 'remove', experimentalWordTiming: true, expBeforeMs: 200, expAfterMs: 200
  });
  assert.equal(xmlExp.wordTimeSpans.length, 1);
  assert.ok(xmlExp.intervals[0][0] > 33500 && xmlExp.intervals[0][1] < 36500);

  // Plain WebVTT
  const vttPayload = `WEBVTT\n\n00:00:30.000 --> 00:00:38.000\n${manualCueLine}\n`;
  const vttExp = TimedText.processVttPayload(vttPayload, 'en', {
    filterMode: 'remove', experimentalWordTiming: true, expBeforeMs: 200, expAfterMs: 200
  });
  assert.equal(vttExp.wordTimeSpans.length, 1);
  assert.ok(vttExp.intervals[0][0] > 33500 && vttExp.intervals[0][1] < 36500);
});

test('content.js: Tier 1 live toggle from Standard full-cue to Experimental sub-cue + live Before/After slider updates', async () => {
  const TimedText = loadTimedTextModule();
  const manualCueLine = 'abcdef ghedjdfdf sadljsfdfetmgs   kasmdaskdnmasdkasd fuck kajsdaskndadk kjasdkjaskjd.';
  const json3Manual = JSON.stringify({
    events: [{ tStartMs: 30000, dDurationMs: 8000, segs: [{ utf8: manualCueLine }] }]
  });
  const parsed = TimedText.processJson3Payload(json3Manual, 'en', {
    filterMode: 'remove', unmuteDelay: 0, experimentalWordTiming: false
  });
  const [estStart, estEnd] = parsed.wordTimeSpans[0];

  const env = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=expTier1',
    storageInitial: {
      enabled: true,
      muteAudio: true,
      unmuteDelay: 0,
      experimentalWordTiming: false,
      expBeforeMs: 250,
      expAfterMs: 250
    }
  });
  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 31.0; // Early inside 30s-38s cue, well BEFORE estimated profanity (~34.6s)
    video.playbackRate = 1;
    video.textTracks = [];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'timedtext.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    await env.emitRuntimeMessage({
      action: 'cleanwebTimedTextSchedule',
      schedule: {
        videoId: 'expTier1',
        scheduleKey: 'expTier1|en|json3',
        baseIntervals: parsed.baseIntervals,
        wordTimeSpans: parsed.wordTimeSpans,
        intervals: parsed.intervals,
        blockedCount: 1
      }
    });

    // Standard mode: 31.0s is inside full-cue [29920, 38000], so video IS muted
    assert.equal(video.muted, true, 'Standard mode must mute at 31.0s inside 30s-38s manual cue');

    // Toggle Experimental mode ON live via storage change -> 31.0s is well before estStart, so video UNMUTES immediately!
    env.emitStorageChange({ experimentalWordTiming: { oldValue: false, newValue: true } });
    assert.equal(video.muted, false, 'Experimental mode must UNMUTE at 31.0s (clean portion before cussword)');

    // Seek to estStart - 100ms (inside default Before=250ms buffer) -> MUST mute
    video.currentTime = (estStart - 100) / 1000;
    video.dispatchEvent(new Event('seeked'));
    assert.equal(video.muted, true, 'Experimental mode must MUTE inside Before=250ms buffer');

    // Shrink Before buffer live to 0ms -> estStart - 100ms is now outside mute window -> MUST unmute!
    env.emitStorageChange({ expBeforeMs: { oldValue: 250, newValue: 0 } });
    assert.equal(video.muted, false, 'Shrinking expBeforeMs to 0ms live must unmute at estStart-100ms');

    // Seek to middle of estimated word -> MUST mute even with Before=0, After=0
    env.emitStorageChange({ expAfterMs: { oldValue: 250, newValue: 0 } });
    video.currentTime = ((estStart + estEnd) / 2) / 1000;
    video.dispatchEvent(new Event('seeked'));
    assert.equal(video.muted, true, 'Experimental mode must MUTE during estimated word span');

    // Seek to 37.2s (after cussword, still inside 30s-38s cue) -> MUST unmute!
    video.currentTime = 37.2;
    video.dispatchEvent(new Event('seeked'));
    assert.equal(video.muted, false, 'Experimental mode must UNMUTE at 37.2s (clean tail after cussword)');
  } finally {
    env.cleanup();
  }
});

test('content.js: Tier 2 HTML5 TextTrack (VTTCue 30s-38s) experimental sub-cue muting & DOM overlay non-interference', async () => {
  const TimedText = loadTimedTextModule();
  const cueLine = 'abcdef ghedjdfdf sadljsfdfetmgs   kasmdaskdnmasdkasd fuck kajsdaskndadk kjasdkjaskjd.';
  const expectedSpan = TimedText.estimateWordSpansInCue(cueLine, 30000, 38000, Rules.findProfanityMatches(cueLine))[0];
  const [estStart, estEnd] = expectedSpan;

  const env = createMockDomEnv({
    hostname: 'player.example.com',
    href: 'https://player.example.com/watch/42',
    storageInitial: {
      enabled: true,
      muteAudio: true,
      unmuteDelay: 0,
      experimentalWordTiming: true,
      expBeforeMs: 250,
      expAfterMs: 250
    }
  });
  try {
    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 31.0; // Early clean portion of the 30s-38s cue
    video.playbackRate = 1;

    const trackListeners = new Map();
    const cue = { startTime: 30.0, endTime: 38.0, text: cueLine };
    const track = {
      kind: 'subtitles',
      language: 'en',
      mode: 'showing',
      activeCues: [cue],
      addEventListener(ev, fn) {
        if (!trackListeners.has(ev)) trackListeners.set(ev, []);
        trackListeners.get(ev).push(fn);
      }
    };
    video.textTracks = [track];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'timedtext.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 25));

    // Fire cuechange at 31.0s
    for (const fn of (trackListeners.get('cuechange') || [])) fn();

    // Subtitle text must be sanitized immediately, while audio stays UNMUTED at 31.0s!
    assert.ok(!cue.text.includes('fuck'), 'VTTCue text must be cleaned immediately on cuechange');
    assert.equal(video.muted, false, 'Tier 2 experimental mode must stay UNMUTED at 31.0s (NOT block whole 8s cue)');

    // Even if the player also renders a parallel DOM subtitle overlay, it must clean text WITHOUT clobbering sub-cue mute
    const subOverlay = new env.MockElement('DIV');
    subOverlay.className = 'vjs-text-track-display';
    const subText = new env.MockText(cueLine);
    subOverlay.appendChild(subText);
    env.body.appendChild(subOverlay);
    const obs = env.getObserver();
    if (obs) obs.cb([{ type: 'childList', target: env.body, addedNodes: [subOverlay], removedNodes: [] }]);
    await new Promise(r => setTimeout(r, 25));
    assert.ok(!subText.nodeValue.includes('fuck'), 'Parallel DOM subtitle overlay must still be cleaned');
    assert.equal(video.muted, false, 'Parallel DOM overlay must NOT override Tier 2 experimental sub-cue schedule');

    // Advance into estimated word window -> MUST mute!
    video.currentTime = ((estStart + estEnd) / 2) / 1000;
    video.dispatchEvent(new Event('seeked'));
    assert.equal(video.muted, true, 'Tier 2 experimental mode must MUTE during estimated word window');

    // Advance past word window (37.2s) -> MUST unmute!
    video.currentTime = 37.2;
    video.dispatchEvent(new Event('seeked'));
    assert.equal(video.muted, false, 'Tier 2 experimental mode must UNMUTE at 37.2s after word finishes');
  } finally {
    env.cleanup();
  }
});

// =========================================================================
// 11. TR/EN/DE LANGUAGE PACKS, CUSTOM WORDS, SPEECH PROFILES & SUBTITLES-ONLY MODE (v3.3 / v2.3)
// =========================================================================

test('shared.js: TR/EN/DE language settings, normalizeWordList, filterLanguages, and filterPageText', () => {
  assert.equal(Shared.normalizeWordEntry('  Spoiler  '), 'spoiler');
  assert.equal(Shared.normalizeWordEntry('a'), '');
  assert.equal(Shared.normalizeWordEntry('!!!'), '');
  assert.deepEqual(Shared.normalizeWordList(['Spoiler', 'spoiler', 'x', 'Custom Word', '  custom   word ']), ['spoiler', 'custom word']);

  const s = Shared.normalizeSettings({
    language: 'de',
    filterPageText: false,
    filterLanguages: { tr: false, en: true, de: true },
    customBlockedWords: ['SpoilerX', 'spoilerx', 'bad phrase'],
    customAllowedWords: ['Damn']
  });
  assert.equal(s.language, 'de');
  assert.equal(s.filterPageText, false);
  assert.deepEqual(s.filterLanguages, { tr: false, en: true, de: true });
  assert.deepEqual(s.customBlockedWords, ['spoilerx', 'bad phrase']);
  assert.deepEqual(s.customAllowedWords, ['damn']);
});

test('rules.js: filterLanguages toggles, customBlockedWords (zero-ReDoS), and customAllowedWords', () => {
  // Disable TR & DE, keep EN only
  const enOnlyCtx = { filterLanguages: { tr: false, en: true, de: false } };
  assert.equal(Rules.findProfanityMatches('siktir git', enOnlyCtx).length, 0, 'TR disabled must skip TR profanity');
  assert.equal(Rules.findProfanityMatches('Du Arschloch!', enOnlyCtx).length, 0, 'DE disabled must skip DE profanity');
  assert.equal(Rules.findProfanityMatches('what the fuck', enOnlyCtx).length, 1, 'EN enabled must still catch EN profanity');

  // Custom blocked words (including regex metacharacters escaped safely & multi-word phrase)
  const customCtx = {
    customBlockedWords: ['spoilerx', 'secret ending', 'foo(bar)+'],
    customAllowedWords: ['damn', 'schlampe']
  };
  assert.equal(Rules.findProfanityMatches('Huge spoilerx ahead!', customCtx).length, 1);
  assert.equal(Rules.findProfanityMatches('Not myspoilerxword', customCtx).length, 0, 'Custom word must respect word boundaries');
  assert.equal(Rules.findProfanityMatches('Wait for the secret ending now.', customCtx).length, 1);
  assert.equal(Rules.findProfanityMatches('Oh damn it worked.', customCtx).length, 0, 'Custom allowed word must override built-in EN rule');
  assert.equal(Rules.findProfanityMatches('Er sagte Schlampe.', customCtx).length, 0, 'Custom allowed word must override built-in DE rule');
});

test('timedtext.js: TR/EN/DE language-aware speech-timing profiles & custom word propagation', () => {
  const TimedText = loadTimedTextModule();
  assert.equal(TimedText.resolveLangProfile('tr-TR'), 'tr');
  assert.equal(TimedText.resolveLangProfile('de-DE'), 'de');
  assert.equal(TimedText.resolveLangProfile('en-US'), 'en');
  assert.equal(TimedText.resolveLangProfile('ja'), 'neutral');

  // English function-word compression: "the of to in is and fuck thoroughness"
  // Under 'en', compressed function words before "fuck" pull "fuck" earlier than under neutral weighting
  const enSentence = 'the of to in is and fuck thoroughness';
  const enMatches = Rules.findProfanityMatches(enSentence);
  const enSpan = TimedText.estimateWordSpansInCue(enSentence, 10000, 18000, enMatches, 'en')[0];
  const neutralSpan = TimedText.estimateWordSpansInCue(enSentence, 10000, 18000, enMatches, '')[0];
  assert.ok(enSpan[0] < neutralSpan[0], `EN function-word compression should place match earlier (${enSpan[0]} < ${neutralSpan[0]})`);

  // German multi-letter phoneme clustering: "Geschwindigkeit Scheiße klatsch"
  const deSentence = 'Geschwindigkeitsbegrenzung Scheiße los';
  const deMatches = Rules.findProfanityMatches(deSentence, { pageLang: 'de' });
  const deSpan = TimedText.estimateWordSpansInCue(deSentence, 20000, 26000, deMatches, 'de')[0];
  assert.ok(deSpan[0] > 22000 && deSpan[1] < 26000, `Expected valid DE sub-cue span, got ${JSON.stringify(deSpan)}`);

  // Turkish syllable-timed weighting with soft-g (ğ)
  const trSentence = 'Ağaçların gölgesinde siktir dedik';
  const trMatches = Rules.findProfanityMatches(trSentence, { pageLang: 'tr' });
  const trSpan = TimedText.estimateWordSpansInCue(trSentence, 5000, 11000, trMatches, 'tr')[0];
  assert.ok(trSpan[0] > 7000 && trSpan[1] < 11000, `Expected valid TR sub-cue span, got ${JSON.stringify(trSpan)}`);

  // Custom blocked word works inside YouTube json3 timedtext payloads
  const json3Custom = JSON.stringify({
    events: [{ tStartMs: 10000, dDurationMs: 4000, segs: [{ utf8: 'Big spoilerx reveal right now.' }] }]
  });
  const res = TimedText.processJson3Payload(json3Custom, 'en', {
    filterMode: 'remove',
    customBlockedWords: ['spoilerx'],
    experimentalWordTiming: true,
    expBeforeMs: 200,
    expAfterMs: 200
  });
  assert.equal(res.blockedCount, 1);
  assert.ok(!res.modifiedText.includes('spoilerx'));
  assert.equal(res.wordTimeSpans.length, 1);
});

test('content.js: filterPageText=false skips page text while still filtering & muting video subtitles', async () => {
  const env = createMockDomEnv({
    hostname: 'player.example.com',
    href: 'https://player.example.com/video/1',
    storageInitial: {
      enabled: true,
      filterMode: 'remove',
      filterPageText: false,
      muteAudio: true,
      unmuteDelay: 0,
      whitelistedDomains: []
    }
  });
  try {
    const para = new env.MockElement('P');
    const paraText = new env.MockText('Page article says fuck here', para);
    para.appendChild(paraText);
    env.body.appendChild(para);

    const video = new env.MockElement('VIDEO');
    video.paused = false;
    video.ended = false;
    video.muted = false;
    video.currentTime = 5.0;
    video.playbackRate = 1;
    const trackListeners = new Map();
    const cue = { startTime: 4.0, endTime: 7.0, text: 'Subtitle says fuck now' };
    video.textTracks = [{
      kind: 'subtitles',
      language: 'en',
      mode: 'showing',
      activeCues: [cue],
      addEventListener(ev, fn) {
        if (!trackListeners.has(ev)) trackListeners.set(ev, []);
        trackListeners.get(ev).push(fn);
      }
    }];
    env.body.appendChild(video);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'timedtext.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 35));

    // Normal page text must remain UNTOUCHED when filterPageText=false
    assert.equal(paraText.nodeValue, 'Page article says fuck here', 'Page text must stay untouched in subtitles-only mode');

    // Video subtitle must STILL be filtered and muted!
    for (const fn of (trackListeners.get('cuechange') || [])) fn();
    assert.ok(!cue.text.includes('fuck'), 'Video subtitles must still be filtered when filterPageText=false');
    assert.equal(video.muted, true, 'Video audio must still mute when filterPageText=false');

    // Live toggle filterPageText -> true scans and cleans the page paragraph immediately
    env.emitStorageChange({ filterPageText: { oldValue: false, newValue: true } });
    await new Promise(r => setTimeout(r, 35));
    assert.ok(!paraText.nodeValue.includes('fuck'), 'Re-enabling filterPageText live must clean page text');
  } finally {
    env.cleanup();
  }
});

// =========================================================================
// 12. SMART SUBSTITUTE MODE (TR/EN/DE MORPHOLOGY) & CONTEXTUAL CLEAN REMOVE (v3.4 / v2.4)
// =========================================================================

test('rules.js: Substitute mode covers EN/DE/TR grammar, Turkish morphology (mahvet-, arka-), custom = sub, and NEVER emits sacred words or lanet', () => {
  // English collocation, inflection, a/an agreement, copula & case preservation
  assert.equal(Rules.filterTextContent('You are an ASS.', 'substitute').text, 'You are terrible.');
  assert.equal(Rules.filterTextContent('You are an asshole!', 'substitute').text, 'You are terrible!');
  assert.equal(Rules.filterTextContent('What an asshole!', 'substitute').text, 'What a jerk!');
  assert.equal(Rules.filterTextContent('Only a dumbass would fall for that.', 'substitute').text, 'Only a jerk would fall for that.');
  assert.equal(Rules.filterTextContent('a shitty day', 'substitute').text, 'an awful day');
  assert.equal(Rules.filterTextContent('fuck her', 'substitute').text, 'screw her');
  assert.equal(Rules.filterTextContent('Fuck that', 'substitute').text, 'Screw that');
  assert.equal(Rules.filterTextContent('What the fuck is going on?', 'substitute').text, 'What the heck is going on?');
  assert.equal(Rules.filterTextContent('This fucking car broke down.', 'substitute').text, 'This freaking car broke down.');
  assert.equal(Rules.filterTextContent('He fucked up the demo.', 'substitute').text, 'He messed up the demo.');
  assert.equal(Rules.filterTextContent('I do not give a fuck.', 'substitute').text, 'I do not give a darn.');
  assert.equal(Rules.filterTextContent('Fuck off!', 'substitute').text, 'Get lost!');
  assert.equal(Rules.filterTextContent('Piss off and leave!', 'substitute').text, 'Get lost and leave!');
  assert.equal(Rules.filterTextContent('Holy shit, look at that!', 'substitute').text, 'Holy cow, look at that!');
  assert.equal(Rules.filterTextContent('That is complete bullshit.', 'substitute').text, 'That is complete nonsense.');
  assert.equal(Rules.filterTextContent('Stop being such a dick.', 'substitute').text, 'Stop being such a jerk.');
  assert.equal(Rules.filterTextContent('He hurt my dick in sports.', 'substitute').text, 'He hurt my thing in sports.');
  assert.equal(Rules.filterTextContent('Cover your tits.', 'substitute').text, 'Cover your chest.');
  assert.equal(Rules.filterTextContent('OMFG WTF STFU', 'substitute').text, 'NO WAY WHAT THE HECK BE QUIET');
  assert.equal(Rules.filterTextContent('YouTube [ __ ] test', 'substitute').text, 'YouTube test');

  // German gender & idiom preservation
  assert.equal(Rules.filterTextContent('Du bist ein riesiges Arschloch!', 'substitute', false, '*', { pageLang: 'de' }).text, 'Du bist ein riesiges Ekel!');
  assert.equal(Rules.filterTextContent('Halt die Klappe du Hurensohn!', 'substitute', false, '*', { pageLang: 'de' }).text, 'Halt die Klappe du Idiot!');
  assert.equal(Rules.filterTextContent('Ach du Scheiße, der Zug ist weg!', 'substitute', false, '*', { pageLang: 'de' }).text, 'Ach du meine Güte, der Zug ist weg!');
  assert.equal(Rules.filterTextContent('Das ist totale Scheiße.', 'substitute', false, '*', { pageLang: 'de' }).text, 'Das ist totale Katastrophe.');
  assert.equal(Rules.filterTextContent('So eine verdammte Kacke schon wieder.', 'substitute', false, '*', { pageLang: 'de' }).text, 'So eine verdammte Panne schon wieder.');
  assert.equal(Rules.filterTextContent('So eine Drecksau lässt überall Müll liegen.', 'substitute', false, '*', { pageLang: 'de' }).text, 'So eine Nervensäge lässt überall Müll liegen.');
  assert.equal(Rules.filterTextContent('Der Typ ist eine echte Arschgeige.', 'substitute', false, '*', { pageLang: 'de' }).text, 'Der Typ ist eine echte Nervensäge.');
  assert.equal(Rules.filterTextContent('Diese Missgeburt von einem Code funktioniert nicht.', 'substitute', false, '*', { pageLang: 'de' }).text, 'Diese Katastrophe von einem Code funktioniert nicht.');
  assert.equal(Rules.filterTextContent('Fick dich und deine Regeln!', 'substitute', false, '*', { pageLang: 'de' }).text, 'Verzieh dich und deine Regeln!');
  assert.equal(Rules.filterTextContent('Verpiss dich endlich!', 'substitute', false, '*', { pageLang: 'de' }).text, 'Verzieh dich endlich!');
  assert.equal(Rules.filterTextContent('Das ist komplett beschissen.', 'substitute', false, '*', { pageLang: 'de' }).text, 'Das ist komplett mies.');
  assert.equal(Rules.filterTextContent('Das ist total verkackt.', 'substitute', false, '*', { pageLang: 'de' }).text, 'Das ist total vermasselt.');

  // Turkish morphology-preserving stem swaps (mahvet-, arka-) & idiom mapping
  assert.equal(Rules.filterTextContent('sikecekmişsin', 'substitute', false, '*', { pageLang: 'tr' }).text, 'mahvedecekmişsin');
  assert.equal(Rules.filterTextContent('ortalığı sikti', 'substitute', false, '*', { pageLang: 'tr' }).text, 'ortalığı mahvetti');
  assert.equal(Rules.filterTextContent('bunu sikerim', 'substitute', false, '*', { pageLang: 'tr' }).text, 'bunu mahvederim');
  assert.equal(Rules.filterTextContent('götündekileri temizle', 'substitute', false, '*', { pageLang: 'tr' }).text, 'arkandakileri temizle');
  assert.equal(Rules.filterTextContent('götünden uydurma', 'substitute', false, '*', { pageLang: 'tr' }).text, 'arkandan uydurma');
  assert.equal(Rules.filterTextContent('götüne bak', 'substitute', false, '*', { pageLang: 'tr' }).text, 'arkana bak');
  assert.equal(Rules.filterTextContent('götünü kaldır koltuktan', 'substitute', false, '*', { pageLang: 'tr' }).text, 'poponu kaldır koltuktan');
  assert.equal(Rules.filterTextContent('götünün üstüne düştü', 'substitute', false, '*', { pageLang: 'tr' }).text, 'poponun üstüne düştü');
  assert.equal(Rules.filterTextContent('götüne tekme attı', 'substitute', false, '*', { pageLang: 'tr' }).text, 'popona tekme attı');
  assert.equal(Rules.filterTextContent('Ne biçim götveren herif.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Ne biçim terbiyesiz herif.');
  assert.equal(Rules.filterTextContent('Siktir git buradan.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Defol git buradan.');
  assert.equal(Rules.filterTextContent('Hasiktir cüzdanı unuttum!', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Yok artık cüzdanı unuttum!');
  assert.equal(Rules.filterTextContent('Ya bu ne biçim iş amk yeter artık', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Ya bu ne biçim iş yeter artık');
  assert.equal(Rules.filterTextContent('Benimle taşşak mı geçiyorsun?', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Benimle dalga mı geçiyorsun?');
  assert.equal(Rules.filterTextContent('Yarrak gibi olmuş.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Şey gibi olmuş.');
  assert.equal(Rules.filterTextContent('Çok boktan bir film.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Çok berbat bir film.');
  assert.equal(Rules.filterTextContent('Puştluk yapma doğruyu söyle bana.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Terbiyesizlik yapma doğruyu söyle bana.');
  assert.equal(Rules.filterTextContent('Bunun amına koyayım ya, yine bozuldu.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Olacak iş değil ya, yine bozuldu.');
  assert.equal(Rules.filterTextContent('Senin ecdadını sikerim adam ol.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Olacak iş değil adam ol.');
  assert.equal(Rules.filterTextContent('Sikeyim böyle trafiği iki saattir bekliyoruz.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Olmaz olsun böyle trafiği iki saattir bekliyoruz.');
  assert.equal(Rules.filterTextContent('Amcık ağızlı herif sus artık.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Kaba ağızlı herif sus artık.');

  // Custom word = replacement syntax
  assert.equal(
    Rules.filterTextContent('Huge SpoilerX reveal!', 'substitute', false, '*', { customBlockedWords: ['spoilerx = [hidden]'] }).text,
    'Huge [hidden] reveal!'
  );

  // STRICT GUARD: ZERO Allah / sacred religious names / lanet across ALL TR/EN/DE profanity inputs
  const forbiddenSubRe = /\b(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet)\b/i;
  const allProfaneInputs = [
    'fuck', 'fucking', 'fucked', 'fuck off', 'what the fuck', 'motherfucker', 'shit', 'bullshit',
    'holy shit', 'goddamn', 'damn', 'asshole', 'bitch', 'dick', 'pussy', 'cunt', 'whore', 'slut',
    'tits', 'boobs', 'wtf', 'omfg', 'stfu', 'lmfao', 'piss off', 'bastard', 'douchebag',
    'Arschloch', 'Scheiße', 'Ach du Scheiße', 'Hurensohn', 'Fick dich', 'Verpiss dich',
    'beschissen', 'verkackt', 'Fotze', 'Schlampe', 'Miststück', 'Drecksau', 'Wichser', 'Vollidiot',
    'siktir', 'siktir git', 'hasiktir', 'sikecekmişsin', 'sikeyim', 'ananı sikeyim', 'amına koyayım',
    'amk', 'aq', 'orospu çocuğu', 'piç kurusu', 'götveren', 'götündekileri', 'yarrak', 'taşşak',
    'boktan', 'döl israfı', 'gerizekalı', 'şerefsiz', 'pezevenk', 'gavat', 'kodumun'
  ];
  for (const sample of allProfaneInputs) {
    const out = Rules.filterTextContent(sample, 'substitute').text;
    assert.ok(!forbiddenSubRe.test(out), `Forbidden sacred/lanet word emitted for ${JSON.stringify(sample)} -> ${JSON.stringify(out)}`);
    assert.equal(Rules.findProfanityMatches(out).length, 0, `Substitute output must itself be 100% clean: ${JSON.stringify(sample)} -> ${JSON.stringify(out)}`);
  }
});

test('rules.js & timedtext.js: Clean/Remove mode prunes contextual pre/post words safely & json3 Substitute preserves full replacement', () => {
  // Contextual pre/post pruning + orphan punctuation/conjunction cleanup + smart substitute fallback in Clean (remove) mode
  assert.equal(Rules.filterTextContent('fuck her', 'remove').text, '');
  assert.equal(Rules.filterTextContent('Fuck off!', 'remove').text, '');
  assert.equal(Rules.filterTextContent('Oh fuck!', 'remove').text, '');
  assert.equal(Rules.filterTextContent('Piss off and leave me alone!', 'remove').text, 'Leave me alone!');
  assert.equal(Rules.filterTextContent('what the fuck is that?', 'remove').text, 'what is that?');
  assert.equal(Rules.filterTextContent('Goddamn it, I left my keys!', 'remove').text, 'I left my keys!');
  assert.equal(Rules.filterTextContent('Ach du Scheiße, der Zug ist weg!', 'remove', false, '*', { pageLang: 'de' }).text, 'Der Zug ist weg!');
  assert.equal(Rules.filterTextContent('Geh mir nicht auf den Sack, du Pisser!', 'remove', false, '*', { pageLang: 'de' }).text, 'Geh mir nicht auf den Sack!');
  assert.equal(Rules.filterTextContent('Seni gidi piç kurusu, yakaladım seni.', 'remove', false, '*', { pageLang: 'tr' }).text, 'Yakaladım seni.');
  assert.equal(Rules.filterTextContent('Senin ecdadını sikerim adam ol.', 'remove', false, '*', { pageLang: 'tr' }).text, 'Adam ol.');
  assert.equal(Rules.filterTextContent('Ağzına sıçayım senin ne yaptın arabaya!', 'remove', false, '*', { pageLang: 'tr' }).text, 'Ne yaptın arabaya!');
  // Required grammatical slots fall back to natural substitute instead of senseless fragments!
  assert.equal(Rules.filterTextContent('You are an ASS.', 'remove').text, 'You are terrible.');
  assert.equal(Rules.filterTextContent('He is a piece of shit.', 'remove').text, 'He is a piece of junk.');
  assert.equal(Rules.filterTextContent('My dick hurts.', 'remove').text, 'My thing hurts.');
  assert.equal(Rules.filterTextContent('Benimle taşşak mı geçiyorsun sen?', 'remove', false, '*', { pageLang: 'tr' }).text, 'Benimle dalga mı geçiyorsun sen?');
  // Must NOT over-prune articles before innocent nouns!
  assert.equal(Rules.filterTextContent('This is a fucking car.', 'remove').text, 'This is a car.');

  // TimedText json3 segmented cue in Substitute mode (longer replacement must not be clipped!)
  const TimedText = loadTimedTextModule();
  const payload = JSON.stringify({
    events: [{
      tStartMs: 2000,
      dDurationMs: 3000,
      segs: [
        { utf8: 'This' },
        { utf8: ' fucking', tOffsetMs: 600 },
        { utf8: ' update works!', tOffsetMs: 1200 }
      ]
    }]
  });
  const subRes = TimedText.processJson3Payload(payload, 'en', { filterMode: 'substitute', unmuteDelay: 0 });
  const parsed = JSON.parse(subRes.modifiedText);
  const fullRendered = parsed.events[0].segs.map(s => s.utf8).join('');
  assert.equal(fullRendered, 'This freaking update works!');
  assert.equal(subRes.blockedCount, 1);
  assert.equal(subRes.intervals.length, 1);
});

test('red-team regressions (v3.4.2): Moby-Dick FP, accented NFD sub, s**t, pissed/badass/fucked over, scheißegal/Fickt euch, TR idioms & json3 orphan punct', () => {
  // FP guard: Moby-Dick
  assert.deepEqual(Rules.findProfanityMatches('Herman Melville wrote Moby-Dick.'), []);

  // EN idioms, pre-masked stars, badass, pissed off vs pissed on, OMFG no way
  assert.equal(Rules.filterTextContent('He got fucked over by a bunch of bastards.', 'substitute').text, 'He got cheated by a bunch of jerks.');
  assert.equal(Rules.filterTextContent('He is a badass developer.', 'substitute').text, 'He is an awesome developer.');
  assert.equal(Rules.filterTextContent('I am so pissed off right now!', 'substitute').text, 'I am so ticked off right now!');
  assert.equal(Rules.filterTextContent('He pissed on the floor.', 'substitute').text, 'He peed on the floor.');
  assert.equal(Rules.filterTextContent('What a s**t show.', 'substitute').text, 'What a crap show.');
  assert.equal(Rules.filterTextContent('OMFG, no way!', 'substitute').text, 'WHOA, no way!');
  assert.equal(Rules.filterTextContent('"Fuck you," he shouted.', 'remove').text, '"Screw you," he shouted.');
  assert.equal(Rules.filterTextContent('Bullshit! That is total horseshit!', 'remove').text, 'That is total nonsense!');

  // DE idioms & redundancy guards
  assert.equal(Rules.filterTextContent('Das ist mir scheißegal.', 'substitute', false, '*', { pageLang: 'de' }).text, 'Das ist mir völlig egal.');
  assert.equal(Rules.filterTextContent('Fickt euch alle!', 'substitute', false, '*', { pageLang: 'de' }).text, 'Verzieht euch alle!');
  assert.equal(Rules.filterTextContent('Du blöder Wichser!', 'substitute', false, '*', { pageLang: 'de' }).text, 'Du blöder Trottel!');
  assert.equal(Rules.filterTextContent('“Arschloch!” rief er.', 'remove', false, '*', { pageLang: 'de' }).text, '“Ekel!” rief er.');

  // TR NFD accents, dotted İ uppercase, classic idioms (ayvayı yemek, suyunu çıkarmak, berbat, umurumda değil)
  assert.equal(Rules.filterTextContent('s\u0301i\u0301k\u0301t\u0301i\u0301r git!', 'substitute', false, '*', { pageLang: 'tr' }).text, 'defol git!');
  assert.equal(Rules.filterTextContent('AMINA KOYAYIM!', 'substitute', false, '*', { pageLang: 'tr' }).text, 'OLACAK İŞ DEĞİL!');
  assert.equal(Rules.filterTextContent('Boku yedik resmen!', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Ayvayı yedik resmen!');
  assert.equal(Rules.filterTextContent('Bokunu çıkardınız artık!', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Suyunu çıkardınız artık!');
  assert.equal(Rules.filterTextContent('Bok gibi hava var bugün.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Berbat hava var bugün.');
  assert.equal(Rules.filterTextContent('Sikim gibi olmuş.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Berbat olmuş.');
  assert.equal(Rules.filterTextContent('Sikimde değil açıkçası.', 'substitute', false, '*', { pageLang: 'tr' }).text, 'Umurumda değil açıkçası.');

  // TimedText json3 multi-segment orphan punctuation cleanup in remove mode
  const TimedText = loadTimedTextModule();
  const splitCue = JSON.stringify({
    events: [{ tStartMs: 1000, dDurationMs: 2500, segs: [{ utf8: 'Fuck' }, { utf8: ' off!', tOffsetMs: 400 }] }]
  });
  const remOut = JSON.parse(TimedText.processJson3Payload(splitCue, 'en', { filterMode: 'remove' }).modifiedText);
  assert.equal(remOut.events[0].segs.map(s => s.utf8).join(''), '', 'Segmented json3 cue reduced to bare "!" must clear to empty');
});

// =========================================================================
// 13. EVASION, HOMOGLYPHS, PROTECTED SPANS, EXPANDED TR/EN/DE, TIMEDTEXT/DOM, REDOS & APF-SETTINGS
// =========================================================================

test('rules.js: Unicode homoglyphs, fullwidth, math bold/sans-serif, extended invisibles & pure RU/EL safety', () => {
  const evasions = [
    'What the f\u0443ck is this?', // Cyrillic у
    'Yeter art\u0131k \u0430mk!', // Cyrillic а
    'Hadi s\u0456kt\u0456r git!', // Cyrillic і
    'Total sh\u0456t show.', // Cyrillic і
    'Stop being a b\u0456tch.', // Cyrillic і
    'Du \u0410rschloch!', // Cyrillic А
    'Ach du Schei\u03B2e!', // Greek β
    '\uFF46\uFF55\uFF43\uFF4B this noise', // Fullwidth fuck
    '\uFF53\uFF49\uFF4B\uFF54\uFF49\uFF52 git', // Fullwidth siktir
    '\uD835\uDC1F\uD835\uDC2E\uD835\uDC1C\uD835\uDC24 that', // Math bold fuck
    '\uD835\uDDF3\uD835\uDE02\uD835\uDDF0\uD835\uDDF8 that', // Math sans-serif fuck
    'f\u200Euck this', // LRM
    's\u034Fiktir git', // CGJ
    'f\u2061u\u2062c\u2069k', // Invisible function application / directional isolate
    'f\uFE00uck', // Variation selector
    'f\u202Au\u202Eck' // Directional embedding/pop
  ];

  for (const sample of evasions) {
    assert.ok(Rules.findProfanityMatches(sample).length >= 1, `Missed homoglyph/invisible evasion: ${JSON.stringify(sample)}`);
    const subOut = Rules.filterTextContent(sample, 'substitute').text;
    assert.equal(Rules.findProfanityMatches(subOut).length, 0, `Substitute left profanity on ${JSON.stringify(sample)} -> ${JSON.stringify(subOut)}`);
  }

  // Pure Russian, Ukrainian, Greek, digit+Cyrillic & German Scheibe must remain 100% clean
  const safeScripts = [
    '\u0431\u043e\u043a \u043e \u0431\u043e\u043a', // бок о бок
    '\u0441\u043e\u0441\u043a\u0430 \u0434\u043b\u044f \u043c\u0430\u043b\u044b\u0448\u0430', // соска для малыша
    '\u0410\u0421\u0421 \u0441\u0438\u0441\u0442\u0435\u043c\u0430', // АСС система
    '\u044d\u0442\u043e \u0444\u0430\u043a\u0442', // это факт
    '\u03b1\u03c0\u03cc \u03c4\u03b7\u03bd \u0391\u03b8\u03ae\u03bd\u03b1', // από την Αθήνα
    '1\u0421 \u0438 300\u0440', // 1С и 300р
    'Die Scheibe des Fensters klirrte.' // Scheibe (not Scheiße)
  ];

  for (const text of safeScripts) {
    assert.deepEqual(Rules.findProfanityMatches(text), [], `False positive on clean script: ${JSON.stringify(text)}`);
  }
});

test('rules.js: protected spans (localhost/IPv4 URLs, Windows/POSIX paths) vs slash/underscore obfuscation', () => {
  const safeTech = [
    'http://localhost:3000/fuck',
    'localhost:3000/fuck',
    'http://127.0.0.1:8080/shit',
    'C:\\Users\\test\\ass\\config.json',
    '/var/log/shit-app/debug.log',
    '/home/m\u00FCller/ass/log',
    'my_fuck_var',
    'a_b_test',
    'user_amk_id'
  ];
  for (const text of safeTech) {
    assert.deepEqual(Rules.findProfanityMatches(text), [], `False positive on protected tech span: ${JSON.stringify(text)}`);
  }

  const obfuscated = [
    '/f/u/c/k',
    'What the f/u/c/k man',
    'Bu ne a/m/k',
    'Stop f_u_c_k around',
    'That f_u_c_k_ing bug',
    'Hadi s_i_k_t_i_r_git'
  ];
  for (const text of obfuscated) {
    assert.ok(Rules.findProfanityMatches(text).length >= 1, `Missed slash/underscore obfuscation: ${JSON.stringify(text)}`);
  }
});

test('rules.js: expanded TR/EN/DE profanity & inflections + strict false-positive guards', () => {
  const caught = [
    // TR
    'amkoyim', 'am\u0131nakodu\u011fum', 'a.m.\u0131.n.a koyay\u0131m', 'da\u015fak ge\u00e7me', 'da\u015f\u015fak',
    's\u00fcrt\u00fck gibi', 'o s\u0131\u00e7t\u0131', 'sen s\u0131\u00e7t\u0131n', 'yine s\u0131\u00e7acak', 'her \u015feye s\u0131\u00e7m\u0131\u015f',
    'geri zekal\u0131 herif', 's/i/k/t/i/r git', 'seni p/i/\u00e7',
    // EN
    'fuxk', '@$$hole', 'm*****f*****', 'f u c k i n g bug', 'a s s h o l e',
    's h i t t y day', 'b u l l s h i t', 'butthole', 'bumhole', 'fuckwit',
    'fuckboy', 'fuccboi', 'fuckery', 'fucktard', 'cumshot', 'cumming',
    'cumslut', 'cumbag', 'jizz', 'jackoff', 'jerkoff', 'jacking off', 'jerking off',
    'scumbag', 'shitbag', 'shite', 'gobshite',
    // DE
    'Nutte', 'Nutten', 'Arschl0ch', 'Dreckst\u00fcck', 'Mistkerl', 'Mistvieh',
    'Schweinehund', 'Sauhund', 'Sackgesicht', 'Hackfresse', 'Fickfresse',
    'Fickfehler', 'sch3i\u00dfe'
  ];

  for (const sample of caught) {
    assert.ok(Rules.findProfanityMatches(sample).length >= 1, `Missed expanded profanity: ${JSON.stringify(sample)}`);
  }

  const cleanGuards = [
    'Tarlada bir s\u0131\u00e7an g\u00f6rd\u00fck.',
    '\u00c7ocuk havaya s\u0131\u00e7ramak istedi.',
    'Aslan av\u0131na pustu.',
    'Sessizce k\u00f6\u015feye pustuk ve pustum.',
    'A mild pustule and pustular rash.',
    'Die Kinder pusten die Kerzen aus; er pustet und ich puste.',
    'Die Wertigkeit des Asses im Spiel.',
    'Der Verlust eines Asses.',
    'He stepped out to smoke a fag.',
    'Taking a quick fag break.',
    'Graduated summa cum laude and magna cum laude.',
    'She took Jack off the list.'
  ];

  for (const text of cleanGuards) {
    assert.deepEqual(Rules.findProfanityMatches(text), [], `False positive on guard: ${JSON.stringify(text)}`);
  }
});

test('rules.js: substitute & remove completeness (star-masked tokens, Fickfresse/Fickfehler, sıç- fallback, homoglyph custom sub, R2)', () => {
  const forbiddenSubRe = /\b(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet)\b/i;

  // Star-masked tokens must yield clean, non-empty, R2-compliant substitutes (never "")
  const maskedTokens = ['sh*t', 's*it', 'c*nt', 'd*ck', 'p***y', 'a*shole', 'm*****f*****'];
  for (const tok of maskedTokens) {
    const out = Rules.filterTextContent(tok, 'substitute').text;
    assert.ok(out.trim().length > 0, `Masked token ${tok} substituted to empty string`);
    assert.ok(!out.includes('*'), `Masked token ${tok} retained '*' in substitute: ${JSON.stringify(out)}`);
    assert.ok(!forbiddenSubRe.test(out), `Forbidden substitute word on ${tok}: ${JSON.stringify(out)}`);
    assert.equal(Rules.findProfanityMatches(out).length, 0, `Substitute output still matched profanity for ${tok}: ${JSON.stringify(out)}`);
  }

  // German Fickfresse / Fickfehler must map to a mild German noun, NOT "vergiss"
  for (const deWord of ['Fickfresse', 'Fickfehler']) {
    const out = Rules.filterTextContent(`Du bist ein ${deWord}!`, 'substitute', false, '*', { pageLang: 'de' }).text;
    assert.ok(!/\bvergiss\b/i.test(out), `${deWord} must not map to "vergiss", got ${JSON.stringify(out)}`);
    assert.ok(!forbiddenSubRe.test(out), `Forbidden word in ${out}`);
    assert.equal(Rules.findProfanityMatches(out, { pageLang: 'de' }).length, 0);
  }

  // Turkish sıç- verbs in remove mode must fall back to natural substitute (never senseless fragment)
  const sicRemove = Rules.filterTextContent('Her \u015feyi s\u0131\u00e7t\u0131.', 'remove', false, '*', { pageLang: 'tr' }).text;
  assert.ok(!sicRemove.includes('s\u0131\u00e7'), `s\u0131\u00e7t\u0131 leaked in remove mode: ${JSON.stringify(sicRemove)}`);
  assert.notEqual(sicRemove.trim(), 'Her \u015feyi.', 's\u0131\u00e7t\u0131 in remove mode must not leave senseless fragment "Her şeyi."');
  assert.ok(sicRemove.length > 'Her şeyi.'.length, `Expected substitute fallback in remove mode, got ${JSON.stringify(sicRemove)}`);
  assert.ok(!forbiddenSubRe.test(sicRemove));

  // Custom word = replacement works through homoglyphs and extended zero-width characters
  const customCtx = { customBlockedWords: ['spoilerx = [hidden]'] };
  assert.equal(Rules.filterTextContent('Watch out for sp\u043e\u0456lerx!', 'substitute', false, '*', customCtx).text, 'Watch out for [hidden]!');
  assert.equal(Rules.filterTextContent('Watch out for s\u200Ep\u034Foilerx!', 'substitute', false, '*', customCtx).text, 'Watch out for [hidden]!');
});

test('timedtext.js & content.js: new patterns/substitutes work in json3, srv3, WebVTT & DOM text nodes', async () => {
  const TimedText = loadTimedTextModule();

  // json3 with homoglyph + Fickfehler
  const json3 = JSON.stringify({
    events: [
      { tStartMs: 1000, dDurationMs: 2000, segs: [{ utf8: 'What the ' }, { utf8: 'f\u0443ck', tOffsetMs: 400 }, { utf8: ' now', tOffsetMs: 800 }] },
      { tStartMs: 4000, dDurationMs: 2000, segs: [{ utf8: 'So ein Fickfehler!' }] }
    ]
  });
  const jRes = TimedText.processJson3Payload(json3, 'en', { filterMode: 'substitute', unmuteDelay: 0 });
  assert.equal(jRes.blockedCount, 2);
  assert.ok(!jRes.modifiedText.includes('f\u0443ck'));
  assert.ok(!jRes.modifiedText.includes('Fickfehler'));
  assert.equal(jRes.baseIntervals.length, 2);

  // srv3 XML with star-masked token
  const srv3 = '<timedtext><body><p t="2000" d="1500"><s>Pure</s><s t="300"> sh*t</s><s t="700"> show</s></p></body></timedtext>';
  const xRes = TimedText.processXmlPayload(srv3, 'en', { filterMode: 'substitute', unmuteDelay: 0 });
  assert.equal(xRes.blockedCount, 1);
  assert.ok(!xRes.modifiedText.includes('sh*t'));
  assert.ok(xRes.modifiedText.includes('crap'));

  // WebVTT with Turkish sıçtı
  const vtt = 'WEBVTT\n\n00:00:05.000 --> 00:00:07.500\nHer \u015feyi s\u0131\u00e7t\u0131.\n';
  const vRes = TimedText.processVttPayload(vtt, 'tr', { filterMode: 'remove', unmuteDelay: 0 });
  assert.equal(vRes.blockedCount, 1);
  assert.ok(!vRes.modifiedText.includes('s\u0131\u00e7t\u0131'));
  assert.deepEqual(vRes.baseIntervals, [[4920, 7500]]);

  // DOM text-node integration via mock DOM environment
  const env = createMockDomEnv({
    hostname: 'news.example.com',
    href: 'https://news.example.com/article',
    storageInitial: { enabled: true, filterMode: 'substitute', muteAudio: false, whitelistedDomains: [] }
  });
  try {
    const pBad1 = new env.MockElement('P');
    const tBad1 = new env.MockText('Total f\u0443ck and f_u_c_k_ing mess.', pBad1);
    pBad1.appendChild(tBad1);
    const pBad2 = new env.MockElement('P');
    const tBad2 = new env.MockText('What sh*t luck!', pBad2);
    pBad2.appendChild(tBad2);
    const pSafe = new env.MockElement('P');
    const tSafe = new env.MockText('Visit http://localhost:3000/fuck or C:\\Users\\test\\ass\\config.json with s\u0131\u00e7an and smoke a fag.', pSafe);
    pSafe.appendChild(tSafe);

    env.body.appendChild(pBad1);
    env.body.appendChild(pBad2);
    env.body.appendChild(pSafe);

    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'rules.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'timedtext.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, 'content.js'), 'utf8'), env.sandbox);
    await new Promise(r => setTimeout(r, 35));

    assert.equal(Rules.findProfanityMatches(tBad1.nodeValue).length, 0, `DOM node not cleaned: ${tBad1.nodeValue}`);
    assert.ok(!tBad2.nodeValue.includes('sh*t') && tBad2.nodeValue.includes('crap'), `Unexpected DOM substitute: ${tBad2.nodeValue}`);
    assert.equal(
      tSafe.nodeValue,
      'Visit http://localhost:3000/fuck or C:\\Users\\test\\ass\\config.json with s\u0131\u00e7an and smoke a fag.',
      'Protected URL/path & FP guards must remain untouched in DOM'
    );
  } finally {
    env.cleanup();
  }
});

test('rules.js: extended zero-ReDoS probes (s*x, p*x, homoglyph & separator bursts < 50 ms)', () => {
  Rules.filterTextContent('warmup fuck siktir', 'remove');
  const probes = [
    's' + '*'.repeat(20000) + 'x',
    'p' + '*'.repeat(20000) + 'x',
    'f\u0443' + '*'.repeat(20000) + 'k',
    ('f\u200E' + 'u').repeat(10000),
    'a.m.\u0131.n.a.'.repeat(3000)
  ];
  for (const s of probes) {
    const t0 = performance.now();
    Rules.filterTextContent(s, 'remove');
    const elapsed = performance.now() - t0;
    assert.ok(elapsed < 50, `ReDoS regression (${elapsed.toFixed(1)} ms) on ${s.slice(0, 16)}...`);
  }
});

test('apf-settings.json: valid JSON, APF schema intact & every regex key triggers Unicode giu flag', () => {
  const apfPath = path.resolve(EXT_DIR, '..', 'apf-settings.json');
  const apf = JSON.parse(fs.readFileSync(apfPath, 'utf8'));
  assert.equal(apf.filterMethod, 2);
  assert.equal(apf.defaultWordMatchMethod, 0);
  assert.ok(Array.isArray(apf.iWordAllowlist) && apf.iWordAllowlist.length >= 38);
  assert.ok(Array.isArray(apf.wordAllowlist));
  assert.ok(apf.words && typeof apf.words === 'object');

  const keys = Object.keys(apf.words);
  assert.ok(keys.length >= 6, 'Expected at least 6 regex entries in apf-settings.json');
  for (const key of keys) {
    const entry = apf.words[key];
    assert.equal(entry.matchMethod, 3, `Expected regex matchMethod=3 on ${key.slice(0, 32)}`);
    assert.ok(/[^\u0000-\u00ff]/.test(key), `APF Word.ts requires non-Latin-1 char (e.g. \\u011f) for 'giu' flag: ${key.slice(0, 48)}`);
    assert.doesNotThrow(() => new RegExp(key, 'giu'), `Invalid RegExp in apf-settings.json: ${key.slice(0, 48)}`);
  }

  const regexes = keys.map(k => new RegExp(k, 'giu'));
  const matchesAny = (text) => regexes.some(re => {
    re.lastIndex = 0;
    return re.test(text);
  });

  // Clean guard: "Biraz rende kaşar ekle üzerine." must NOT match any APF rule
  assert.equal(matchesAny('Biraz rende ka\u015far ekle \u00fczerine.'), false, 'APF rules must not false-positive on "rende kaşar"');

  // Newly added DE compounds must match APF rules
  for (const deWord of ['Hundesohn', 'Kackschei\u00dfe', 'Schwanzlutscher', 'Schlappschwanz', 'verwichster']) {
    assert.equal(matchesAny(deWord), true, `APF rules missed DE compound: ${deWord}`);
  }
});

test('regression: DE compounds (Hundesohn/Kackscheiße/Schwanzlutscher/Schlappschwanz/verwichster) & O(N^2) dense homoglyph guard', () => {
  const forbiddenSubRe = /\b(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet)\b/i;
  const deCompounds = ['Hundesohn', 'Hundes\u00f6hne', 'Kackschei\u00dfe', 'Schwanzlutscher', 'Schlappschwanz', 'verwichster'];

  for (const word of deCompounds) {
    assert.ok(Rules.findProfanityMatches(word, { pageLang: 'de' }).length >= 1, `Missed DE compound: ${word}`);

    const subOut = Rules.filterTextContent(`So ein ${word}!`, 'substitute', false, '*', { pageLang: 'de' }).text;
    assert.ok(!subOut.toLowerCase().includes(word.toLowerCase()), `Substitute leaked ${word}: ${subOut}`);
    assert.ok(!forbiddenSubRe.test(subOut), `Forbidden substitute emitted for ${word}: ${subOut}`);
    assert.equal(Rules.findProfanityMatches(subOut, { pageLang: 'de' }).length, 0, `Substitute still profane for ${word}: ${subOut}`);

    const remOut = Rules.filterTextContent(`Du ${word}!`, 'remove', false, '*', { pageLang: 'de' }).text;
    assert.ok(!remOut.toLowerCase().includes(word.toLowerCase()), `Remove leaked ${word}: ${remOut}`);
    assert.equal(Rules.findProfanityMatches(remOut, { pageLang: 'de' }).length, 0, `Remove still profane for ${word}: ${remOut}`);
  }

  // O(N^2) guard: 4,000 dense homoglyph matches must stay fast (< 250 ms) in both substitute and remove modes
  Rules.filterTextContent('warmup f\u0443ck', 'substitute');
  Rules.filterTextContent('warmup f\u0443ck', 'remove');
  const denseHom = 'f\u0443ck '.repeat(4000);

  for (const mode of ['substitute', 'remove']) {
    const t0 = performance.now();
    const res = Rules.filterTextContent(denseHom, mode);
    const elapsed = performance.now() - t0;
    assert.equal(res.count, 4000, `Expected 4000 matches in ${mode} mode, got ${res.count}`);
    assert.equal(Rules.findProfanityMatches(res.text).length, 0, `Output still profane in ${mode} mode`);
    assert.ok(elapsed < 250, `O(N^2) latency regression in ${mode} mode (${elapsed.toFixed(1)} ms >= 250 ms)`);
  }
});

test('gate2 regressions: surrogate-safe censor preserveFirst, ±96 slice boundary, masked-star subs, mixed-sep/NBSP/sıçma/IPv6/UNC/rel-path', () => {
  const hasLoneSurrogate = (str) => {
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code >= 0xD800 && code <= 0xDBFF) {
        const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
        if (next < 0xDC00 || next > 0xDFFF) return true;
        i++;
      } else if (code >= 0xDC00 && code <= 0xDFFF) {
        return true;
      }
    }
    return false;
  };

  // 1. Surrogate-safe preserveFirst in censor mode (rules.js + timedtext.js)
  const mathCensor = Rules.filterTextContent('🔥𝐟𝐮𝐜𝐤🔥', 'censor', true, '*').text;
  assert.equal(hasLoneSurrogate(mathCensor), false, `Lone UTF-16 surrogate in censor+preserveFirst output: ${JSON.stringify(mathCensor)}`);
  assert.ok(mathCensor.startsWith('🔥') && mathCensor.endsWith('🔥'), `Surrounding emojis corrupted: ${JSON.stringify(mathCensor)}`);

  const TimedText = loadTimedTextModule();
  const srv3 = '<timedtext><body><p t="1000" d="2000"><s t="0">🔥𝐟𝐮</s><s t="200">𝐜𝐤🔥</s></p></body></timedtext>';
  const srv3Res = TimedText.processTimedTextPayload(srv3, 'https://www.youtube.com/api/timedtext?fmt=srv3&lang=en', {
    filterMode: 'censor', preserveFirst: true, censorChar: '*'
  });
  assert.equal(hasLoneSurrogate(srv3Res.modifiedText), false, `Lone UTF-16 surrogate in srv3 censor+preserveFirst: ${srv3Res.modifiedText}`);

  // 2. ±96-char context-slice boundary parity (no false \b match at slice start)
  assert.equal(
    Rules.filterTextContent('xyou are ' + ' '.repeat(85) + 'an ass.', 'substitute').text,
    'xyou are ' + ' '.repeat(85) + 'a jerk.'
  );
  assert.equal(
    Rules.filterTextContent('zwhat the ' + ' '.repeat(87) + 'fuck!', 'remove').text,
    'zwhat the!'
  );

  // 3. Masked-star tokens matched by EN_CORE_2 must yield non-empty substitutes
  assert.notEqual(Rules.filterTextContent('s**** happens', 'substitute').text.trim(), 'happens');
  assert.notEqual(Rules.filterTextContent('You c***!', 'substitute').text.trim(), 'You!');
  assert.notEqual(Rules.filterTextContent('You are a f***ing idiot.', 'substitute').text, 'You are a idiot.');
  assert.equal(Rules.filterTextContent('f*** off!', 'substitute').text.toLowerCase(), 'get lost!');

  // 4. Missed evasions & Turkish inflections: mixed-sep, NBSP, sıçmak/sıçma, NFD circumflex
  for (const sample of ['f.u-c_k', 'f\u00A0u\u00A0c\u00A0k', 's\u00A0i\u00A0k\u00A0t\u00A0i\u00A0r', 's\u0131\u00e7mak', 's\u0131\u00e7ma', 'A\u0302m\u0131\u0307n\u0301a koyay\u0131m']) {
    assert.ok(Rules.findProfanityMatches(sample).length >= 1, `Missed profanity/evasion: ${JSON.stringify(sample)}`);
  }
  assert.deepEqual(Rules.findProfanityMatches('Tarlada s\u0131\u00e7an ve s\u0131\u00e7rama g\u00f6rd\u00fck.'), []);

  // 5. Protected spans for IPv6 URLs, Windows UNC paths, and relative POSIX/git paths
  for (const safePath of ['http://[::1]:3000/fuck', '\\\\fileserver\\share\\ass\\data.txt', 'a/src/ass/index.js']) {
    assert.deepEqual(Rules.findProfanityMatches(safePath), [], `False positive on path/URL: ${safePath}`);
  }
});

test('gate2 regressions (part 2): geri zekalı, Arschl0ch, daşak geçme, sch3iße substitute/remove', () => {
  assert.equal(Rules.filterTextContent('geri zekal\u0131 herif', 'substitute', false, '*', { pageLang: 'tr' }).text, 'ak\u0131ls\u0131z herif');
  for (const mode of ['substitute', 'remove']) {
    const out = Rules.filterTextContent('Sen geri zekal\u0131 m\u0131s\u0131n?', mode, false, '*', { pageLang: 'tr' }).text;
    assert.ok(out.trim().length > 0 && out.includes('ak\u0131ls\u0131z'), `Expected non-empty substitute in ${mode} mode, got ${JSON.stringify(out)}`);
    assert.equal(Rules.findProfanityMatches(out, { pageLang: 'tr' }).length, 0);
  }
  assert.equal(Rules.filterTextContent('Tam bir geri zekal\u0131.', 'remove', false, '*', { pageLang: 'tr' }).text, 'Tam bir ak\u0131ls\u0131z.');
  assert.equal(Rules.filterTextContent('So ein Arschl0ch!', 'substitute', false, '*', { pageLang: 'de' }).text, 'So ein Ekel!');
  assert.equal(Rules.filterTextContent('Benimle da\u015fak ge\u00e7me', 'remove', false, '*', { pageLang: 'tr' }).text, 'Benimle dalga ge\u00e7me');
  assert.equal(Rules.filterTextContent('Das ist sch3i\u00dfe.', 'remove', false, '*', { pageLang: 'de' }).text, 'Das ist Mist.');
});

test('gate2 challenger regressions: single-star & alternating-star masks, o_ç/a_q evasions, and remove/plural grammar', () => {
  const forbiddenSubRe = /(?<![\p{L}\p{N}])(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet(?:\s+olsun)?)(?![\p{L}\p{N}])/iu;

  // 1. Single-star masked profanity in both substitute & remove modes + alternating-star obfuscations
  const starCases = [
    { text: 'He is a p*ssy.', lang: 'en', subNonEmpty: true },
    { text: 'Such a sl*t.', lang: 'en', subNonEmpty: true },
    { text: 'Suck a c*ck.', lang: 'en', subNonEmpty: true },
    { text: 'What a tw*t.', lang: 'en', subNonEmpty: true },
    { text: 'He is a n*gger.', lang: 'en', subNonEmpty: true },
    { text: 'Tam bir p*\u00e7.', lang: 'tr', subNonEmpty: true },
    { text: 'Bu g*t herif.', lang: 'tr', subNonEmpty: true },
    { text: 'S*k kafal\u0131.', lang: 'tr', subNonEmpty: true },
    { text: 'You b*stard!', lang: 'en', subNonEmpty: true },
    { text: 'D*mn it!', lang: 'en', subNonEmpty: true },
    { text: 'P*ss off!', lang: 'en', subNonEmpty: true },
    { text: 'That wh*re lied.', lang: 'en', subNonEmpty: true },
    { text: 'Nice t*ts.', lang: 'en', subNonEmpty: true },
    { text: 'Du W*chser!', lang: 'de', subNonEmpty: true },
    { text: 'Verp*ss dich!', lang: 'de', subNonEmpty: true },
    { text: 'F*ck dich!', lang: 'de', subNonEmpty: true, expectedSub: 'Verzieh dich!' },
    { text: 'a*m*k', lang: 'tr', subNonEmpty: false },
    { text: 'f*u*c*k you', lang: 'en', subNonEmpty: true },
    { text: 's*i*k*t*i*r', lang: 'tr', subNonEmpty: true }
  ];

  for (const tc of starCases) {
    const ctx = { pageLang: tc.lang };
    assert.ok(Rules.findProfanityMatches(tc.text, ctx).length >= 1, `Missed star-masked profanity: ${tc.text}`);

    for (const mode of ['substitute', 'remove']) {
      const res = Rules.filterTextContent(tc.text, mode, false, '*', ctx);
      assert.ok(res.count >= 1, `Filter count=0 in ${mode} mode for ${tc.text}`);
      assert.ok(!res.text.includes('*'), `Unmasked '*' leaked in ${mode} mode for ${tc.text} -> ${JSON.stringify(res.text)}`);
      assert.equal(Rules.findProfanityMatches(res.text, ctx).length, 0, `Profanity leaked in ${mode} mode: ${tc.text} -> ${JSON.stringify(res.text)}`);
      assert.ok(!forbiddenSubRe.test(res.text), `R2 forbidden word in ${mode} mode: ${tc.text} -> ${JSON.stringify(res.text)}`);
      if (mode === 'substitute' && tc.subNonEmpty) {
        assert.ok(res.text.trim().length > 0, `Empty substitute output for ${tc.text}`);
      }
    }

    if (tc.expectedSub) {
      assert.equal(Rules.filterTextContent(tc.text, 'substitute', false, '*', ctx).text, tc.expectedSub);
    }
  }

  // 2. o_ç and a_q underscore evasions vs snake_case code identifier protection
  for (const bad of ['tam bir o_\u00e7', 'bu adam o_\u00e7', 'tam bir a_q']) {
    assert.ok(Rules.findProfanityMatches(bad, { pageLang: 'tr' }).length >= 1, `Missed underscore evasion: ${bad}`);
    const out = Rules.filterTextContent(bad, 'substitute', false, '*', { pageLang: 'tr' }).text;
    assert.equal(Rules.findProfanityMatches(out, { pageLang: 'tr' }).length, 0, `Leaked underscore evasion: ${out}`);
    assert.ok(!forbiddenSubRe.test(out));
  }
  for (const safeId of ['a_b_test', 'my_fuck_var', 'user_amk_id']) {
    assert.deepEqual(Rules.findProfanityMatches(safeId), [], `False positive on snake_case identifier: ${safeId}`);
  }

  // 3. Clean/remove-mode grammar & plural edge cases
  assert.equal(Rules.filterTextContent('What a load of shite.', 'remove').text, 'What a load of crap.');
  assert.equal(Rules.filterTextContent('What a load of shit.', 'remove').text, 'What a load of crap.');
  assert.equal(Rules.filterTextContent('B\u00f6yle i\u015fin amkoyim.', 'remove', false, '*', { pageLang: 'tr' }).text, 'B\u00f6yle i\u015fin olacak i\u015f de\u011fil.');
  assert.equal(Rules.filterTextContent('m*****f*****s', 'substitute').text, 'jerks');
});

test('gate2 challenger regressions (part 2): f*ck* vs DE fick, p*ssed/p*ssing vs p*ssy, multi-word alternating-star & o_çlar', () => {
  const forbiddenSubRe = /(?<![\p{L}\p{N}])(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet(?:\s+olsun)?)(?![\p{L}\p{N}])/iu;

  const subCases = [
    // B1: f*ck* vs DE fick
    { text: 'What the f*ck!', expected: 'What the heck!' },
    { text: 'F*ck you!', expected: 'Screw you!' },
    { text: 'This f*cking bug', expected: 'This freaking bug' },
    { text: 'He f*cked up.', expected: 'He messed up.' },
    { text: 'f*ckers', expected: 'jerks' },
    { text: 'f*ckwit', expected: 'jerk' },
    { text: 'f*ckery', expected: 'nonsense' },
    { text: 'F*ck dich!', ctx: { pageLang: 'de' }, expected: 'Verzieh dich!' },
    // B2: p*ssed / p*ssing vs p*ssy
    { text: 'He is p*ssed off.', expected: 'He is ticked off.' },
    { text: 'p*ssing me off', expected: 'ticking me off' },
    { text: 'He is a p*ssy.', expected: 'He is a coward.' },
    // C1: multi-word / suffixed alternating-star
    { text: 's*i*k*t*i*r git', ctx: { pageLang: 'tr' }, expected: 'defol git' },
    { text: 'f*u*c*king idiot', expected: 'freaking idiot' },
    { text: 'p*i*\u00e7 kurusu', ctx: { pageLang: 'tr' }, expected: 'terbiyesiz' },
    { text: 'o*r*o*s*p*u \u00e7ocu\u011fu', ctx: { pageLang: 'tr' }, expected: 'terbiyesiz' },
    { text: 'a*m*\u0131*n*a koyay\u0131m', ctx: { pageLang: 'tr' }, expected: 'olacak i\u015f de\u011fil' }
  ];

  for (const tc of subCases) {
    const res = Rules.filterTextContent(tc.text, 'substitute', false, '*', tc.ctx || null);
    assert.equal(res.text, tc.expected, `Unexpected substitute output for ${JSON.stringify(tc.text)}`);
    assert.ok(!forbiddenSubRe.test(res.text), `R2 forbidden word in ${JSON.stringify(res.text)}`);
    assert.equal(Rules.findProfanityMatches(res.text, tc.ctx || null).length, 0, `Profanity leaked in ${JSON.stringify(res.text)}`);
  }

  // B1 DE page check: "F*cken" stays German mild substitute (not English "screw")
  const deFicken = Rules.filterTextContent('F*cken', 'substitute', false, '*', { pageLang: 'de' }).text;
  assert.ok(!/\bscrew\b/i.test(deFicken) && deFicken.trim().length > 0 && !deFicken.includes('*'), `Unexpected DE F*cken substitute: ${JSON.stringify(deFicken)}`);
  assert.ok(!forbiddenSubRe.test(deFicken));
  assert.equal(Rules.findProfanityMatches(deFicken, { pageLang: 'de' }).length, 0);

  // C2: o_çlar evasion detection
  assert.equal(Rules.findProfanityMatches('bu o_\u00e7lar').length, 1);
  const oclarSub = Rules.filterTextContent('bu o_\u00e7lar', 'substitute', false, '*', { pageLang: 'tr' }).text;
  assert.equal(Rules.findProfanityMatches(oclarSub, { pageLang: 'tr' }).length, 0);
  assert.ok(!forbiddenSubRe.test(oclarSub));
});

test('dialogue regressions: baddie/jerk/complaining/snarky, clean-mode do/doing it/did it, WH-fuck, punctuation hygiene & spaced compounds', () => {
  const forbiddenSubRe = /(?<![\p{L}\p{N}])(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet(?:\s+olsun)?)(?![\p{L}\p{N}])/iu;

  const cases = [
    // bitch* family preferences
    ['Life is a bitch.', 'substitute', 'Life is a baddie.'],
    ['Life is a bitch.', 'remove', 'Life is a baddie.'],
    ['You bitch!', 'substitute', 'You baddie!'],
    ['You little bitch!', 'substitute', 'You little baddie!'],
    ['How do you get a bitch', 'substitute', 'How do you get a baddie'],
    ['multiple bitches', 'substitute', 'multiple baddies'],
    ['He is a son of a bitch.', 'substitute', 'He is a jerk.'],
    ['Stop bitching about it.', 'substitute', 'Stop complaining about it.'],
    ['Why are you so bitchy?', 'substitute', 'Why are you so snarky?'],
    // Clean-mode transitive verb "do" / gerund "doing it" / intransitive "did it"
    ["You can't fuck them like you fuck your girlfriend.", 'remove', "You can't do them like you do your girlfriend."],
    ["You can't fuck them like you fuck your girlfriend.", 'substitute', "You can't screw them like you screw your girlfriend."],
    ['You fuck them, you keep on fucking.', 'remove', 'You do them, you keep on doing it.'],
    ['You fuck them, you keep on fucking.', 'substitute', 'You screw them, you keep on screwing.'],
    ["You fucked, you two go swimming.", 'remove', "You did it, you two go swimming."],
    ["You fucked, you two go swimming.", 'substitute', "You hooked up, you two go swimming."],
    ["Don't fuck it up.", 'remove', "Don't mess it up."],
    ["Don't fuck it up.", 'substitute', "Don't mess it up."],
    // WH-word + "the fuck" / "the fuck's"
    ["-Just a minute. -Where the fuck's Alphonse?", 'substitute', "-Just a minute. -Where the heck's Alphonse?"],
    ["-Just a minute. -Where the fuck's Alphonse?", 'remove', "-Just a minute. -Where's Alphonse?"],
    ['Where the fuck is the rest?', 'substitute', 'Where the heck is the rest?'],
    ['Where the fuck is the rest?', 'remove', 'Where is the rest?'],
    ["I don't know who the fuck he is now.", 'substitute', "I don't know who the heck he is now."],
    ["I don't know who the fuck he is now.", 'remove', "I don't know who he is now."],
    // Punctuation hygiene (no ,, or orphan -.) & spaced compounds
    ['And trust me, nigga, they hard to please,', 'remove', 'And trust me, they hard to please,'],
    ['Okay, fuckface, give me the bread. Go ahead.', 'remove', 'Okay, give me the bread. Go ahead.'],
    ['-Yeah. -Fuck you, asshole.', 'remove', '-Yeah.'],
    ['Very funny, fuck face.', 'substitute', 'Very funny, jerk.'],
    ['Very funny, fuck face.', 'remove', 'Very funny, stupid.'],
    ["He's a fucking dumb shit is what he is.", 'substitute', "He's a freaking dumb jerk is what he is."],
    ["He's a fucking dumb shit is what he is.", 'remove', "He's dumb is what he is."],
    ["He's a lazy asshole.", 'remove', "He's lazy."],
    ['Emma Mae says fuck you.', 'substitute', 'Emma Mae says darn you.'],
    ['Emma Mae says fuck you.', 'remove', 'Emma Mae says darn you.'],
    ['The more bitches you got, the more fucking you gonna have to do.', 'remove', 'The more you got, the more you gonna have to do.'],
    ['The more bitches you got, the more fucking you gonna have to do.', 'substitute', 'The more baddies you got, the more screwing you gonna have to do.'],
    // Natural stuff / anything / nothing / Darn. / hyphenated compound
    ["You got Teddy's shit?", 'substitute', "You got Teddy's stuff?"],
    ["You got Teddy's shit?", 'remove', "You got Teddy's stuff?"],
    ["This don't mean shit to me.", 'substitute', "This don't mean anything to me."],
    ["This don't mean shit to me.", 'remove', "This don't mean anything to me."],
    ["I ain't got shit.", 'substitute', "I ain't got anything."],
    ["I ain't got shit.", 'remove', "I ain't got anything."],
    ["Ain't no fuck-free holiday for true macks.", 'remove', "Ain't no free holiday for true macks."],
    ["Ain't no fuck-free holiday for true macks.", 'substitute', "Ain't no screw-free holiday for true macks."],
    ['I pay 3,000 a month for this store Fuck.', 'substitute', 'I pay 3,000 a month for this store Darn.']
  ];

  for (const [input, mode, expected] of cases) {
    const out = Rules.filterTextContent(input, mode, false, '*', { pageLang: 'en' }).text;
    assert.equal(out, expected, `Unexpected ${mode} output for ${JSON.stringify(input)}`);
    assert.ok(!forbiddenSubRe.test(out), `R2 forbidden word in ${JSON.stringify(out)}`);
    assert.equal(Rules.findProfanityMatches(out, { pageLang: 'en' }).length, 0, `Profanity leaked in ${JSON.stringify(out)}`);
  }
});

test('unified architecture regressions: markup/dash seams, NP slots, object-aware verbs, as/the-fuck frames & idiom table', () => {
  const forbiddenSubRe = /(?<![\p{L}\p{N}])(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet(?:\s+olsun)?)(?![\p{L}\p{N}])/iu;

  const cases = [
    // Markup / speaker-dash / ellipsis / capitalization seam cleanup
    ['<i>Shit, she gives you money,</i>', 'remove', '<i>She gives you money,</i>'],
    ['- Fuck! What if it bites me?', 'remove', '- What if it bites me?'],
    ['Shit. Fucking... Fuck this.\nMotherfucker. Fucking... Shit...', 'remove', ''],
    ['Shit. Fucking... Fuck this.\nMotherfucker. Fucking... Shit...', 'substitute', 'Crap. Freaking... Screw this.\nJerk. Freaking... Crap...'],
    ['You pay them. Fucking pay them\nand get them the fuck out of my life!', 'remove', 'You pay them. Pay them\nand get them out of my life!'],
    ['You pay them. Fucking pay them\nand get them the fuck out of my life!', 'substitute', 'You pay them. Freaking pay them\nand get them the heck out of my life!'],
    ["If they're Asian, why the fuck\nthey all got Spanish surnames?", 'remove', "If they're Asian, why\nthey all got Spanish surnames?"],
    ['<i>Emma Mae says, "Fuck y\'all."</i>', 'remove', '<i>Emma Mae says, "Darn y\'all."</i>'],
    ['<i>Emma Mae says, "Fuck y\'all."</i>', 'substitute', '<i>Emma Mae says, "Darn y\'all."</i>'],
    // Object-aware verb/gerund & suffix-first inflection
    ['And you keep on fucking her.', 'remove', 'And you keep on doing her.'],
    ['You can\'t fuck them like you fucking your girlfriend.', 'remove', 'You can\'t do them like you doing your girlfriend.'],
    ['You can\'t fuck them like you fucking your girlfriend.', 'substitute', 'You can\'t screw them like you screwing your girlfriend.'],
    ['Fuck them real good and fuck them real good real often.', 'remove', 'Do them real good and do them real good real often.'],
    ['Everybody was fucking in the \'60s.', 'remove', 'Everybody was doing it in the \'60s.'],
    ['Everybody was fucking in the \'60s.', 'substitute', 'Everybody was screwing in the \'60s.'],
    ["we weren't fucking.", 'remove', "we weren't doing it."],
    ["- You didn't just fuck, you were fucking.", 'remove', "- You didn't just do it, you were doing it."],
    ['to get butt-fucked by him.', 'remove', 'to get messed with by him.'],
    ['to get butt-fucked by him.', 'substitute', 'to get screwed by him.'],
    ['he don\'t like being dicked.', 'remove', 'he don\'t like being messed with.'],
    ["I'm gonna dick the guys.", 'remove', "I'm gonna mess with the guys."],
    ['not bullshitting with Merv on TV.', 'remove', 'not bluffing with Merv on TV.'],
    ['when he starts bitching about his wife,', 'remove', 'when he starts complaining about his wife,'],
    ['After three years jerking off on series,', 'remove', 'After three years messing around on series,'],
    // as fuck / the fuck / idiom table
    ['becoming rich as fuck for it', 'remove', 'becoming rich for it'],
    ['becoming rich as fuck for it', 'substitute', 'becoming rich as heck for it'],
    ['The fuck?', 'remove', 'What?'],
    ['The fuck?', 'substitute', 'The heck?'],
    ['The fuck you all doing here?', 'remove', 'What you all doing here?'],
    ['Get the fuck out of here, you cocksucker.', 'remove', 'Get out of here.'],
    ['Get the fuck out of here, you cocksucker.', 'substitute', 'Get the heck out of here, you jerk.'],
    ['Fuck him or her or whatever the fuck it is.', 'remove', 'Forget him or her or whatever it is.'],
    ['- Fucking A, he did.', 'remove', '- Heck yeah, he did.'],
    ['Rick respects the shit out of him.', 'remove', 'Rick respects the heck out of him.'],
    ['Slapping the piss out of me.', 'remove', 'Slapping the heck out of me.'],
    ['That was after a shitload of work.', 'remove', 'That was after a ton of work.'],
    ['for a shit-ton of products', 'substitute', 'for a ton of products'],
    ['He is not a sick fuck like you.', 'remove', 'He is not a sicko like you.'],
    ['No shooting the shit on set, no talking shit.', 'remove', 'No shooting the breeze on set, no talking trash.'],
    ['Eat shit, Booth!', 'remove', 'Eat dirt, Booth!'],
    ['That is deep shit for them.', 'remove', 'That is deep trouble for them.'],
    ['Fifty grand for doing fuck all?', 'remove', 'Fifty grand for doing nothing at all?'],
    ['for doing fucking dick, I think', 'remove', 'for doing nothing, I think'],
    ['and he shit a brick.', 'remove', 'and he dropped a brick.'],
    ["they'll happily fuck off back to Manila.", 'remove', "they'll happily take off back to Manila."],
    // Unified NP slots & possessive/intensifier edge cases
    ['You kicked Bruce Lee\'s ass?', 'remove', 'You kicked Bruce Lee\'s rear?'],
    ['I want a motherfucking pig!', 'remove', 'I want a pig!'],
    ['They seem really pissed off at me.', 'remove', 'They seem really ticked off at me.'],
    ['with the no-bullshit crowd.', 'remove', 'with the no-nonsense crowd.'],
    ['Shit can always go south.', 'remove', 'Things can always go south.'],
    ['I need to know right now, no bullshit.', 'remove', 'I need to know right now, no nonsense.'],
    ['Fuck that shit. World War II.', 'remove', 'World War II.'],
    ['- Fuck that shit.\n- In the face?', 'remove', '- Forget that.\n- In the face?'],
    ['- Deborah.\n- Fuck Deborah.', 'remove', '- Deborah.\n- Forget Deborah.']
  ];

  for (const [input, mode, expected] of cases) {
    const out = Rules.filterTextContent(input, mode, false, '*', { pageLang: 'en' }).text;
    assert.equal(out, expected, `Unexpected ${mode} output for ${JSON.stringify(input)}`);
    assert.ok(!forbiddenSubRe.test(out), `R2 forbidden word in ${JSON.stringify(out)}`);
    assert.equal(Rules.findProfanityMatches(out, { pageLang: 'en' }).length, 0, `Profanity leaked in ${JSON.stringify(out)}`);
  }
});

test('trilingual 9-movie regressions (v3.4.3): markup/seam/a-an, EN verb+the-fuck, DE compounds/inflections, TR morphology/idioms & FP guards', () => {
  const forbiddenSubRe = /(?<![\p{L}\p{N}])(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet(?:\s+olsun)?)(?![\p{L}\p{N}])/iu;

  // FP guards: Moby Dick with space, non-TR "boka" (Nordic/Boka Bay)
  assert.deepEqual(Rules.findProfanityMatches('Moby Dick is a classic novel.', { pageLang: 'en' }), []);
  assert.deepEqual(Rules.findProfanityMatches("Moby Dick'lerden.", { pageLang: 'tr' }), []);
  assert.deepEqual(Rules.findProfanityMatches('We visited Boka Bay in Montenegro.', { pageLang: 'en' }), []);
  assert.deepEqual(Rules.findProfanityMatches('Du kan boka biljetter online.', { pageLang: 'sv' }), []);

  const cases = [
    // Category 1: Cross-language markup, seam punctuation, a->an, pussy! fix
    ['en', 'What a fucking idiot.', 'remove', 'What an idiot.'],
    ['en', "I'm not a fucking athlete.", 'remove', "I'm not an athlete."],
    ['en', '"Who?" What are you, a fucking owl?', 'remove', '"Who?" What are you, an owl?'],
    ['en', '{\\an8}Shit! Shit! Shit!', 'remove', ''],
    ['de', '<font color="yellow">- Scheiße!</font>', 'remove', ''],
    ['de', '<font color="yellow">Scheiße! Wovon redest du hier?</font>', 'remove', '<font color="yellow">Wovon redest du hier?</font>'],
    ['en', 'We got every right to fucking be here. Fuck you!', 'remove', 'We got every right to be here.'],
    ['de', '10! Scheiße!', 'remove', '10!'],
    ['tr', 'Hoşça kal. Siktir git.', 'remove', 'Hoşça kal.'],
    ['tr', '...kitaptan. Orospu çocuğu, kitaptan.', 'remove', '...kitaptan. Kitaptan.'],
    ['tr', '- Orospunun evladı...\n- Sorun değil, boş ver.', 'remove', '- Sorun değil, boş ver.'],
    ['tr', '...boktan kayaya tırnaklarıyla kazımışlardı.', 'remove', '...kayaya tırnaklarıyla kazımışlardı.'],
    ['en', "- That's for European pussy!", 'substitute', "- That's for European stuff!"],
    ['en', 'The fucking Moby Dicks.', 'substitute', 'The freaking Moby Dicks.'],
    // Category 2: EN generalized idioms & Clean slots
    ['en', 'Shut the fuck up!', 'substitute', 'Shut the heck up!'],
    ['en', 'Shut the fuck up!', 'remove', 'Shut up!'],
    ['en', 'Buzz us the fuck out of here.', 'substitute', 'Buzz us the heck out of here.'],
    ['en', 'Buzz us the fuck out of here.', 'remove', 'Buzz us out of here.'],
    ['en', '-The fuck would you bring this out?', 'substitute', '-The heck would you bring this out?'],
    ['en', '{\\an8}The fuck are you?', 'remove', '{\\an8}What are you?'],
    ['en', "I don't give a fuck about your safe word!", 'remove', "I don't give a darn about your safe word!"],
    ['en', "I'm sorry. God-fucking-damn it.", 'substitute', "I'm sorry. Freaking darn it."],
    ['en', "I'm sorry. God-fucking-damn it.", 'remove', "I'm sorry."],
    ['en', 'God damn it!', 'substitute', 'Darn it!'],
    ['en', 'God damn it!', 'remove', ''],
    ['en', 'Holy fucking shit.', 'substitute', 'Oh boy.'],
    ['en', 'Holy fucking shit.', 'remove', ''],
    ['en', "-Who's gonna clean this fuckin' shit?", 'substitute', "-Who's gonna clean this freaking crap?"],
    ['en', "-Who's gonna clean this fuckin' shit?", 'remove', "-Who's gonna clean this crap?"],
    ['en', 'You are a fuck-up,', 'remove', 'You are a mess-up,'],
    ['en', 'We had, literally, a fuckload of money.', 'substitute', 'We had, literally, a ton of money.'],
    ['en', "<i>There's a shit ton of...</i>", 'substitute', "<i>There's a ton of...</i>"],
    ['en', 'Son of a fucking bitch!\nOkay, okay... Geez!', 'substitute', 'Freaking jerk!\nOkay, okay... Geez!'],
    ['en', 'Son of a fucking bitch!\nOkay, okay... Geez!', 'remove', 'Okay, okay... Geez!'],
    ['en', 'You fucking asshole! You fucking did this!', 'remove', 'You did this!'],
    ['en', 'REESE: <i>That was our ass-to-ass transition.</i>', 'remove', 'REESE: <i>That was our rear-to-rear transition.</i>'],
    // Category 3: DE compounds, inflections, idioms & Clean slots
    ['de', 'Ich erschieße deine Scheißkatze!', 'substitute', 'Ich erschieße deine blöde Katze!'],
    ['de', 'Ich erschieße deine Scheißkatze!', 'remove', 'Ich erschieße deine Katze!'],
    ['de', 'der keine Scheißpizza bestellt hat!', 'remove', 'der keine Pizza bestellt hat!'],
    ['de', 'Diese verdammten Scheißmutanten.', 'substitute', 'Diese verdammten blöden Mutanten.'],
    ['de', '<font color="cyan">Jordan, mach die Scheiß-Tür auf!</font>', 'substitute', '<font color="cyan">Jordan, mach die blöde Tür auf!</font>'],
    ['de', '<font color="cyan">Jordan, mach die Scheiß-Tür auf!</font>', 'remove', '<font color="cyan">Jordan, mach die Tür auf!</font>'],
    ['de', 'Du! Raus aus dieser Scheiß-Karre!', 'substitute', 'Du! Raus aus dieser blöden Karre!'],
    ['de', 'weil das verfickte Junkies sind.', 'substitute', 'weil das miese Junkies sind.'],
    ['de', 'weil das verfickte Junkies sind.', 'remove', 'weil das Junkies sind.'],
    ['de', 'Du bist ein verficktes Arschloch!', 'substitute', 'Du bist ein mieses Ekel!'],
    ['de', 'Du bist ein verficktes Arschloch!', 'remove', 'Du bist ein Ekel!'],
    ['de', 'Dein Leben ist viel abgefuckter als meins.', 'remove', 'Dein Leben ist viel mieser als meins.'],
    ['de', 'zu so was Beschissenem mit.', 'substitute', 'zu so was Miesem mit.'],
    ['de', 'würde diesen Wichsern vertrauen?', 'substitute', 'würde diesen Blödmännern vertrauen?'],
    ['de', '- Wichst du?', 'substitute', '- Pfuschst du?'],
    ['de', 'Ihr könntet Geld kacken!', 'remove', 'Ihr könntet Geld machen!'],
    ['de', 'und scheißt wieder ins Haus.', 'substitute', 'und macht wieder ins Haus.'],
    ['de', 'Scheiß auf ihn!', 'substitute', 'Vergiss ihn!'],
    ['de', 'Scheiß drauf. Geht auch so.', 'substitute', 'Egal. Geht auch so.'],
    ['de', 'Scheiß drauf. Geht auch so.', 'remove', 'Geht auch so.'],
    ['de', 'Verpisst euch. Macht euch nützlich!', 'remove', 'Macht euch nützlich!'],
    ['de', '"Ohne Scheiß, um 16 Uhr war der Dow Jones gefallen."', 'remove', '"Ehrlich, um 16 Uhr war der Dow Jones gefallen."'],
    ['de', 'Ich hab Scheiße gebaut.', 'remove', 'Ich hab Mist gebaut.'],
    ['de', 'Sie wollen mich verarschen.', 'remove', 'Sie wollen mich veralbern.'],
    ['de', 'Rede, du Arsch! Los!', 'substitute', 'Rede, du Ekel! Los!'],
    ['de', 'Rede, du Arsch! Los!', 'remove', 'Rede! Los!'],
    ['de', '<font color="yellow">Du Stück Scheiße!</font>', 'remove', ''],
    ['de', 'Weil du eine Schwuchtel bist?', 'substitute', 'Weil du eine Nervensäge bist?'],
    ['de', 'Hat ihr Schwuchtelfreund Rudy meinen Scheiß geklaut?', 'remove', 'Hat ihr Freund Rudy meinen Mist geklaut?'],
    // Category 4: TR morphology, vowel harmony, idioms & Clean slots
    ['tr', '- Hassiktir!\n- Kaçıracaksın.', 'substitute', '- Yok artık!\n- Kaçıracaksın.'],
    ['tr', '- Hassiktir!\n- Kaçıracaksın.', 'remove', '- Kaçıracaksın.'],
    ['tr', 'Siktir, bunu alamasak sikilirdik.', 'remove', 'Bunu alamasak mahvolurduk.'],
    ['tr', "Meğerse her İsviçre'ye gidişinde onu sikiyormuş.", 'substitute', "Meğerse her İsviçre'ye gidişinde onu mahvediyormuş."],
    ['tr', 'Amınıza koyayım ezikler!', 'substitute', 'Olmaz olsun ezikler!'],
    ['tr', 'Amınıza koyayım ezikler!', 'remove', 'Ezikler!'],
    ['tr', 'Geri zekâlı falan değiller.', 'remove', 'Akılsız falan değiller.'],
    ['tr', 'Bu iş boka sardı.', 'substitute', 'Bu iş sarpa sardı.'],
    ['tr', 'Bir boka yaramayan akşam yemeği', 'substitute', 'Bir işe yaramayan akşam yemeği'],
    ['tr', 'Tam on ikiden vuran ilk saksocuya 25 bin dolar!', 'substitute', 'Tam on ikiden vuran ilk terbiyesize 25 bin dolar!'],
    ['tr', "Ferrari'de sikimi ağzında dolandıran oydu.", 'substitute', "Ferrari'de şeyimi ağzında dolandıran oydu."],
    ['tr', 'Ama yapacak bir sik kalmazsa', 'remove', 'Ama yapacak bir şey kalmazsa'],
    ['tr', 'canın ne sikim isterse onu yaparız canım.', 'remove', 'canın ne isterse onu yaparız canım.'],
    ['tr', '- Adım ne benim?\n- Sikimde mi!', 'substitute', '- Adım ne benim?\n- Umurumda mı!'],
    ['tr', '...kimse sikine takmaz.', 'remove', '...kimse umursamaz.'],
    ['tr', 'Siktir et. Hallederim ben.', 'remove', 'Boş ver. Hallederim ben.'],
    ['tr', 'Neden siktir olup gitmiyorsun Hanna?', 'substitute', 'Neden defolup gitmiyorsun Hanna?'],
    ['tr', 'Neden siktir olup gitmiyorsun Hanna?', 'remove', 'Neden gitmiyorsun Hanna?'],
    ['tr', '- Siktir oradan.', 'substitute', '- Hadi oradan.'],
    ['tr', '- Siktir oradan.', 'remove', ''],
    ['tr', 'Siktirin gidin evimden!', 'substitute', 'Defolun gidin evimden!'],
    ['tr', 'Ha siktir!\nSilah çantamı unutmuşum!', 'substitute', 'Yok artık!\nSilah çantamı unutmuşum!'],
    ['tr', 'Ha siktir!\nSilah çantamı unutmuşum!', 'remove', 'Silah çantamı unutmuşum!'],
    ['tr', 'Hadi sikişelim!', 'substitute', 'Hadi yakınlaşalım!'],
    ['tr', 'ofiste sikişmenin yasak olduğunu', 'remove', 'ofiste yakınlaşmanın yasak olduğunu'],
    ['tr', 'Bu amına koyduğumun haplarını son alışında', 'substitute', 'Bu berbat haplarını son alışında'],
    ['tr', 'Bu amına koyduğumun haplarını son alışında', 'remove', 'Bu haplarını son alışında'],
    ['tr', 'Sakin olun amına koyayım!', 'substitute', 'Sakin olun be!'],
    ['tr', 'Sakin olun amına koyayım!', 'remove', 'Sakin olun!'],
    ['tr', 'kendisini bir bok sanan ezik tayfası!', 'remove', 'kendisini bir şey sanan ezik tayfası!'],
    ['tr', 'Onun götünü yırtıp...', 'substitute', 'Onun arkasını yırtıp...'],
    ['tr', 'Ne sandın göt herif?', 'substitute', 'Ne sandın kaba herif?'],
    ['tr', 'Bu şişko göt seninkilerden mi?', 'substitute', 'Bu şişko terbiyesiz seninkilerden mi?'],
    ['tr', 'Göt lalesinden önce onu bulmalıyım.', 'substitute', 'Terbiyesizden önce onu bulmalıyım.'],
    ['tr', 'Aptal mıyım ben Howard?', 'substitute', 'Akılsız mıyım ben Howard?'],
    ['tr', 'OYUNCULAR:\nTÜM ZAMANLARIN EN SALAK ADAMI', 'remove', 'OYUNCULAR:\nTÜM ZAMANLARIN EN AKILSIZ ADAMI'],
    ['tr', 'Yapma, kim alır bu boku?', 'remove', 'Yapma, kim alır bu çöpü?'],
    ['tr', 'Senin gibi bir aptalla birlikte', 'remove', 'Senin gibi bir akılsızla birlikte'],
    ['tr', 'Siz yavşaklara yanlış kızı kaçırdığınızı', 'remove', 'Siz terbiyesizlere yanlış kızı kaçırdığınızı'],
    ['tr', 'Köyün ibnesiyle tanıştığını görüyorum.', 'remove', 'Köyün terbiyesiziyle tanıştığını görüyorum.'],
    ['tr', 'YAPIMCI\nDALYARAKLAR GRUBU', 'remove', 'YAPIMCI\nTERBİYESİZLER GRUBU']
  ];

  for (const [lang, input, mode, expected] of cases) {
    const ctx = { pageLang: lang };
    const out = Rules.filterTextContent(input, mode, false, '*', ctx).text;
    assert.equal(out, expected, `[${lang}/${mode}] Unexpected output for ${JSON.stringify(input)}`);
    assert.ok(!forbiddenSubRe.test(out), `R2 forbidden word in ${JSON.stringify(out)}`);
    assert.equal(Rules.findProfanityMatches(out, ctx).length, 0, `Profanity leaked in ${JSON.stringify(out)}`);
  }
});

test('milestone 1 regressions: Turkish İ, 3rd-person göt-, EN/DE/TR grammar & FN coverage, FP guards & invariants', () => {
  const forbiddenSubRe = /(?<![\p{L}\p{N}])(?:allah|god|gott|tanr[ıi]|lord|jesus|christ|omg|lanet(?:\s+olsun)?)(?![\p{L}\p{N}])/iu;

  // 1. Turkish İ normalization in shared.js & rules.js (new + legacy i\u0307tlik)
  assert.deepEqual(Shared.normalizeWordList(['İTLİK', 'i\u0307tlik']), ['itlik']);
  assert.deepEqual(Shared.normalizeWordList(['İTLİK = kötülük']), ['itlik = kötülük']);
  assert.equal(Rules.filterTextContent('Bu itlik nedir?', 'substitute', false, '*', { pageLang: 'tr', customBlockedWords: ['İTLİK'] }).text, 'Bu nedir?');
  assert.equal(Rules.filterTextContent('Bu İTLİK nedir?', 'substitute', false, '*', { pageLang: 'tr', customBlockedWords: ['i\u0307tlik=hata'] }).text, 'Bu HATA nedir?');
  assert.equal(Rules.findProfanityMatches('Bu itlik nedir?', { pageLang: 'tr', customBlockedWords: ['itlik'], customAllowedWords: ['İTLİK'] }).length, 0);

  // 2. Preserved invariants: default mode, untouched terms, zero leaks & zero sacred/lanet words
  assert.equal(Shared.DEFAULT_SETTINGS.filterMode, 'substitute');
  const preserved = 'He had a hard-on and felt horny; Kraut and dago stay untouched.';
  assert.equal(Rules.filterTextContent(preserved, 'substitute', false, '*', { pageLang: 'en' }).text, preserved);
  assert.equal(Rules.filterTextContent(preserved, 'remove', false, '*', { pageLang: 'en' }).text, preserved);

  // 3. Clean FP guards for newly added EN/DE/TR terms
  const fpGuards = [
    ['en', 'Graduated summa cum laude with cum dividend and cum rights.'],
    ['en', 'He cocked his head and cocked the gun quietly.'],
    ['de', 'Der Hund wedelt mit dem Schwanz.'],
    ['de', 'Die Katze streckt ihren Schwanz beim Schlange stehen.'],
    ['tr', 'Sakson ve Saksonya bölgesinde saksofon çaldı.'],
    ['tr', 'Tarlada sıçan ve sıçrama gördük.'],
    ['tr', 'Tam otuz bir kişi otuzbirinci günde geldi.']
  ];
  for (const [lang, text] of fpGuards) {
    assert.deepEqual(Rules.findProfanityMatches(text, { pageLang: lang }), [], `False positive on [${lang}] ${JSON.stringify(text)}`);
  }

  // 4. Table-driven Milestone 1 fixes & FN coverage across EN/DE/TR in Substitute & Clean modes
  const cases = [
    // TR 3rd-person vs 2nd-person göt-
    ['tr', 'adamın götünün hali', 'substitute', 'adamın arkasının hali'],
    ['tr', 'adamın götündekileri aldı', 'substitute', 'adamın arkasındakileri aldı'],
    ['tr', 'götündekileri çıkar', 'substitute', 'arkandakileri çıkar'],
    // EN possessives, a/an, adjacent duplicate, phrasal verbs, NP intro, dick less, dangling fragments
    ['en', 'we can have our dick hanging out', 'substitute', 'we can have our thing hanging out'],
    ['en', 'her dick joke', 'substitute', 'her thing joke'],
    ['en', 'some other dick', 'substitute', 'some other jerk'],
    ['en', "Tell Bob Hope I think he's a fucking asshole.", 'remove', "Tell Bob Hope I think he's a jerk."],
    ['en', 'You cocksucking motherfucker!', 'substitute', 'You freaking jerk!'],
    ['en', "I'm not fucking with you.", 'remove', "I'm not messing with you."],
    ['en', "I'm not fucking around here.", 'remove', "I'm not messing around here."],
    ['en', "Don't fuck up.", 'remove', "Don't mess up."],
    ['en', 'I love fags.', 'remove', 'I love people.'],
    ['en', 'You big chrome cock-gobbler!', 'remove', 'You big chrome jerk!'],
    ['en', 'Thanks, dick less.', 'substitute', 'Thanks, clueless.'],
    ['en', 'Thanks, dick less.', 'remove', 'Thanks, clueless.'],
    ['en', 'Get the fuck...', 'remove', 'Get out...'],
    ['en', 'So fuck you!', 'remove', ''],
    ['en', 'Starting to shit\nin the house again.', 'remove', 'Starting to mess up\nin the house again.'],
    ['en', 'On cocksucking,\nmotherfucking new issue day?', 'remove', 'On\nnew issue day?'],
    ['tr', '- Bir siktir git!', 'remove', ''],
    // DE -frei(en) preservation
    ['de', 'zur fickfreien Zone', 'substitute', 'zur stressfreien Zone'],
    ['de', 'zur fickfreien Zone', 'remove', 'zur stressfreien Zone'],
    ['de', 'eine arschlochfreie Donniezone.', 'substitute', 'eine ekelfreie Donniezone.'],
    ['de', 'eine arschlochfreie Donniezone.', 'remove', 'eine ekelfreie Donniezone.'],
    // New EN FNs
    ['en', "I'm gonna cum!", 'substitute', "I'm gonna finish!"],
    ['en', "I'm gonna cum!", 'remove', "I'm gonna finish!"],
    ['en', 'we cocked up the traffic', 'substitute', 'we messed up the traffic'],
    ['en', 'we cocked up the traffic', 'remove', 'we messed up the traffic'],
    ['en', 'British shitstick in Shitsburgh', 'substitute', 'British jerk in Dumpville'],
    ['en', 'British shitstick in Shitsburgh', 'remove', 'British in Dumpville'],
    ['en', 'nice boobie', 'substitute', 'nice chest'],
    ['en', 'give you a blowjob', 'substitute', 'give you a favor'],
    ['en', 'a sandpaper dildo', 'substitute', 'a sandpaper toy'],
    ['en', 'an animated boner', 'substitute', 'an animated problem'],
    ['en', 'like a testicle with teeth', 'substitute', 'like an anatomy with teeth'],
    // New DE FNs
    ['de', 'abwichsen und fertigwichsen mit flachwichsern', 'substitute', 'pfuschen und pfuschen mit Blödmännern'],
    ['de', 'Er hat gekackt.', 'substitute', 'Er hat gemacht.'],
    ['de', 'Du Oberarschloch! Hirnkacke! Kackcity!', 'substitute', 'Du Ekel! Unsinn! Müllstadt!'],
    ['de', 'Du Drecksköter in der Dreckspinto!', 'substitute', 'Du Nervensäge in der Schrottkarre!'],
    ['de', 'Arschtreten-Wettbewerb', 'substitute', 'Ärger-Wettbewerb'],
    ['de', 'Hast du einen Pimmel?', 'substitute', 'Hast du einen Ding?'],
    ['de', 'Packen Sie Ihren Schwanz wieder ein!', 'substitute', 'Packen Sie Ihren Ding wieder ein!'],
    ['de', '"Fotze", "Schwanz", "Arschloch".', 'substitute', '"Unverschämte", "Ding", "Ekel".'],
    // New TR FNs
    ['tr', 'beleş sakso çekerim', 'substitute', 'beleş terbiyesizlik çekerim'],
    ['tr', 'beleş sakso çekerim', 'remove', 'beleş terbiyesizlik çekerim'],
    ['tr', 'Willy "siki" Wonka', 'substitute', 'Willy "şeyi" Wonka'],
    ['tr', '...siki tutmuş olacak.', 'substitute', '...belayı tutmuş olacak.'],
    ['tr', 'Gir, sıç dedim.', 'substitute', 'Gir, batır dedim.'],
    ['tr', 'Otuzbir istiyorum. Koca krom otuzbirci!', 'substitute', 'Saçmalık istiyorum. Koca krom terbiyesiz!'],
    ['tr', 'Ne yapıyor bu embesiller?', 'substitute', 'Ne yapıyor bu akılsızlar?'],
    ['tr', 'Ne yapıyor bu embesiller?', 'remove', 'Ne yapıyor bu akılsızlar?']
  ];

  for (const [lang, input, mode, expected] of cases) {
    const ctx = { pageLang: lang };
    const out = Rules.filterTextContent(input, mode, false, '*', ctx).text;
    assert.equal(out, expected, `[${lang}/${mode}] Unexpected output for ${JSON.stringify(input)}`);
    assert.ok(!forbiddenSubRe.test(out), `R2 forbidden word in ${JSON.stringify(out)}`);
    assert.equal(Rules.findProfanityMatches(out, ctx).length, 0, `Profanity leaked in ${JSON.stringify(out)}`);
  }
});

test('milestone 1 runtime & APF regressions: timedtext fallback, MV3 timedtext-hook URL/10MB/outerHTML, apf-settings.json', async () => {
  // 1. timedtext.js unknown payload always includes wordTimeSpans: []
  const TimedText = loadTimedTextModule();
  const unknownRes = TimedText.processTimedTextPayload('not valid xml or vtt', {});
  assert.equal(unknownRes.format, 'unknown');
  assert.deepEqual(unknownRes.wordTimeSpans, []);

  // 2. timedtext-hook.js static zero-outerHTML + dynamic fetch(new URL(...)) & 10 MB MAX_PAYLOAD_BYTES
  const hookPath = path.join(CHROME_DIR, 'timedtext-hook.js');
  const hookSrc = fs.readFileSync(hookPath, 'utf8');
  assert.equal(/\bouterHTML\b/.test(hookSrc), false, 'timedtext-hook.js must not reference outerHTML');

  const json3Small = JSON.stringify({ events: [{ tStartMs: 1000, dDurationMs: 1000, segs: [{ utf8: 'shit' }] }] });
  const bigStr = 'a'.repeat(10 * 1024 * 1024 + 100);
  class OversizeMockXHR {
    constructor() {
      this._listeners = new Map();
      this.readyState = 0;
      this.status = 0;
      this.responseType = '';
      this._responseText = '';
    }
    open(method, url) { this._url = url; this.readyState = 1; }
    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, []);
      this._listeners.get(ev).push(fn);
    }
    removeEventListener() {}
    get responseText() { return this._responseText; }
    get response() { return this._responseText; }
    get responseXML() { return null; }
    send() {
      setTimeout(() => {
        this.status = 200;
        this.readyState = 4;
        this._responseText = bigStr;
        for (const ev of ['readystatechange', 'load', 'loadend']) {
          if (typeof this['on' + ev] === 'function') this['on' + ev]({ type: ev, target: this });
          for (const fn of (this._listeners.get(ev) || [])) fn.call(this, { type: ev, target: this });
        }
      }, 5);
    }
    abort() {}
  }

  const env = createMockDomEnv({
    hostname: 'www.youtube.com',
    href: 'https://www.youtube.com/watch?v=urlTest',
    fetchImpl: async (input) => {
      const u = typeof input === 'string' ? input : (input.url || input.href);
      if (u.includes('oversize=1')) {
        return new Response(json3Small, {
          status: 200,
          headers: { 'content-length': String(10 * 1024 * 1024 + 100) }
        });
      }
      return new Response(json3Small, { status: 200 });
    },
    xhrFactory: OversizeMockXHR
  });
  try {
    const video = new env.MockElement('VIDEO');
    video.paused = true;
    video.ended = false;
    video.currentTime = 0;
    video.playbackRate = 1;
    video.textTracks = [];
    env.body.appendChild(video);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'shared.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'rules.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'timedtext.js'), 'utf8'), env.sandbox);
    vm.runInContext(fs.readFileSync(path.join(CHROME_DIR, 'content.js'), 'utf8'), env.sandbox);
    vm.runInContext(hookSrc, env.sandbox);
    await new Promise(r => setTimeout(r, 20));

    // fetch(new URL(...)) must be intercepted & filtered
    const urlRes = await env.sandbox.window.fetch(new URL('https://www.youtube.com/api/timedtext?v=urlTest&lang=en&fmt=json3'));
    assert.ok(!(await urlRes.text()).includes('shit'), 'fetch(new URL(...)) must intercept timedtext');

    // fetch > 10 MB content-length must fail-open without altering payload
    const bigFetchRes = await env.sandbox.window.fetch(new URL('https://www.youtube.com/api/timedtext?v=urlTest&oversize=1&fmt=json3'));
    assert.equal(await bigFetchRes.text(), json3Small, 'fetch > 10 MB must fail-open');

    // XHR > 10 MB payload must fail-open cleanly
    const bigXhrRes = await new Promise((resolve) => {
      const xhr = new env.sandbox.window.XMLHttpRequest();
      xhr.open('GET', 'https://www.youtube.com/api/timedtext?v=urlTest&fmt=json3');
      xhr.onload = () => resolve(xhr.responseText);
      xhr.send();
    });
    assert.equal(bigXhrRes.length, bigStr.length, 'XHR > 10 MB must fail-open');
  } finally {
    env.cleanup();
  }

  // 3. apf-settings.json: zero \p{M}ğ / \p{N}ğ typos, boka TR-context guard, giu compilation & new terms
  const apf = JSON.parse(fs.readFileSync(path.resolve(EXT_DIR, '..', 'apf-settings.json'), 'utf8'));
  assert.equal(apf.iWordAllowlist.includes('boka'), false, 'apf-settings.json must not blindly allowlist boka');
  const keys = Object.keys(apf.words);
  for (const k of keys) {
    assert.equal(/\\p\{[MN]\}ğ/u.test(k), false, `Stray ğ in character class: ${k.slice(0, 48)}`);
    assert.doesNotThrow(() => new RegExp(k, 'giu'));
  }
  const res = keys.map(k => new RegExp(k, 'giu'));
  const apfMatch = (t) => res.some(r => { r.lastIndex = 0; return r.test(t); });
  assert.equal(apfMatch('Bu iş boka sardı.'), true);
  assert.equal(apfMatch('We visited Boka Bay.'), false);
  assert.equal(apfMatch('Du kan boka biljetter online.'), false);
  for (const term of ['sakso', 'Willy siki Wonka', 'otuzbir', 'I am gonna cum!', 'Pimmel']) {
    assert.equal(apfMatch(term), true, `apf-settings.json missed ${term}`);
  }
  assert.equal(apfMatch('Graduated summa cum laude.'), false);
});

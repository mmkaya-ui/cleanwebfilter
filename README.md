<div align="center">

# CleanWeb

### Context-Aware Multilingual Profanity Filter & Zero-Stutter Video Audio Muter

[![Gecko MV2](https://img.shields.io/badge/Gecko%20MV2-v3.4.5-orange?style=for-the-badge)](cleanweb-firefox/)
[![Chromium MV3](https://img.shields.io/badge/Chromium%20MV3-v2.4.4-4285F4?style=for-the-badge)](profanity-filter-extension/)
[![Languages](https://img.shields.io/badge/Languages-EN%20%C2%B7%20TR%20%C2%B7%20DE-10b981?style=for-the-badge)](#2-language--evasion-coverage)
[![Tests](https://img.shields.io/badge/Tests-68%20%2F%2068%20Passing-22c55e?style=for-the-badge)](#-testing--reproducible-builds)
[![Privacy](https://img.shields.io/badge/Data%20Collection-None-6366f1?style=for-the-badge)](#-privacy--security)
[![License: AGPL-3.0 / Commercial](https://img.shields.io/badge/License-AGPL--3.0%20%2F%20Commercial-b91c1c?style=for-the-badge)](#-license)

**CleanWeb** is a fast, zero-dependency, 100% local browser extension that filters web pages and mutes video profanity in real time across **English, Turkish, and German** — preserving sentence grammar, idioms, morphology, code blocks, URLs, and safe everyday vocabulary without playback stutter.

[Editions](#-editions--downloads) • [Key Features](#-key-features) • [Installation](#-installation) • [Benchmarks](#-benchmarks--verification) • [Architecture](#3-three-tier-video--audio-engine) • [Testing & Builds](#-testing--reproducible-builds)

</div>

---

## 📦 Editions & Downloads

This repository contains every edition of CleanWeb plus a companion configuration for Advanced Profanity Filter (APF):

| Edition | Path | Version | Target Browsers | Ready-to-Install Package |
| :--- | :--- | :---: | :--- | :--- |
| **CleanWeb (AMO Public Listed)** | [`cleanweb-firefox/`](cleanweb-firefox/) | `3.4.5` | Gecko Desktop & Android (`142.0+`, ID `cleanweb@mmkaya.github.io`) | [`releases/cleanweb-amo-public.zip`](releases/cleanweb-amo-public.zip) (`129 KB`) |
| **CleanWeb v3 (Gecko Unlisted)** | [`cleanweb-firefox/`](cleanweb-firefox/) | `3.4.5` | Gecko Desktop & Android (`142.0+`, ID `cleanweb-v3@mmkaya.github.io`) | [`releases/cleanweb-firefox-v3.zip`](releases/cleanweb-firefox-v3.zip) (`129 KB`) |
| **CleanWeb Filter (Chromium MV3)** | [`profanity-filter-extension/`](profanity-filter-extension/) | `2.4.4` | Chrome, Edge, Brave, Opera, Vivaldi, Orion (iOS/iPadOS) | [`releases/profanity-filter-extension.zip`](releases/profanity-filter-extension.zip) (`132 KB`) |
| **APF Companion Ruleset** | [`apf-settings.json`](apf-settings.json) | `v3.4.5` | Advanced Profanity Filter import (`matchMethod: 3` Unicode `giu`) | [`apf-settings.json`](apf-settings.json) (`20 KB`) |

All 15 shared core files (`rules.js`, `shared.js`, `timedtext.js`, `content.js`, `i18n.js`, popup, options, tokens, icons) are **100% SHA-256 byte-for-byte identical** across the Gecko MV2 and Chromium MV3 editions.

---

## ✨ Key Features

### 1. Three Smart Filtering Modes
- **Substitute *(Default)*:** Replaces profanity with natural, context-aware mild wording that preserves case, idioms, gender, and inflection across English, Turkish, and German — and **never** emits religious or sacred names. See [FILTER-EXAMPLES.md](FILTER-EXAMPLES.md) for trilingual transformation examples.
- **Clean / Remove:** Removes profanity along with dangling context words, fixes **`a ↔ an`** agreement automatically (`"What a f***ing idiot."` → `"What an idiot."`), strips orphan punctuation / HTML & SubStation subtitle tags (`<font ...>`, `{\an8}`), preserves compound root nouns (`"deine Sch***katze"` → `"deine Katze"`), and automatically falls back to mild wording when deletion would break grammar.
- **Censor:** Single-pass masking with `*`, `#`, or `•`, optional first-letter preservation (e.g., `f***`, `s***`, UTF-16 surrogate-safe), and zero double-counting.

### 2. Language & Evasion Coverage
- **Built-in TR · EN · DE Packs:** Toggle each language independently in Options.
- **Anti-Evasion Engine:** Catches Unicode homoglyphs (Cyrillic/Greek confusables inside mixed-script tokens while leaving pure Russian/Ukrainian/Greek prose untouched), fullwidth characters, math bold/sans-serif Unicode letters, zero-width/invisible joiners, combining accents (NFD), star-masked tokens (`f***`, `sh***`, `m*****f*****`), and spaced or separator-split obfuscations.
- **Strict False-Positive Guards:** Protects `@handles`, URLs (`https://`, `localhost`, IPv4, IPv6), Windows/UNC/POSIX file paths, `snake_case` code identifiers, code editors, and everyday safe words (`"Moby D***"`, `"d***"` in German prose, `"A** 100 mg"`, `öfke`, `kaşarlı tost`, `gotten`, `Gott`, `Boka Bay`; full list in [FILTER-EXAMPLES.md](FILTER-EXAMPLES.md)).

### 3. Three-Tier Video & Audio Engine
- **Tier 1 — YouTube Turbo (Network Layer):** Intercepts `api/timedtext` streams (`json3`, `srv3`, `WebVTT`) before rendering (`webRequest.filterResponseData` on Gecko MV2; isolated MAIN-world `fetch`/`XHR` hook on Chromium MV3). Delivers millisecond-accurate word-level audio muting on auto-captions with **zero DOM scanning** inside the video player.
- **Tier 2 — HTML5 `TextTrack` (`VTTCue`):** Filters native browser subtitle tracks and coordinates playback muting while preserving pre-existing user mute state.
- **Tier 3 — Smart DOM Caption Observer:** Handles streaming players (Netflix, Prime Video, Disney+, etc.) with site-profiled selectors and zero layout thrashing (`0` `getBoundingClientRect` calls).
- **Experimental Sub-Cue Word-Time Estimation:** Estimates the exact spoken moment of a cussword inside manual/timed cues using cue duration, **TR / EN / DE speech-timing profiles**, syllable weighting, and punctuation pauses — with live configurable **Before / After (ms)** buffers (reducing collateral silence by **~83–88%** compared to full-cue muting).

### 4. Material 3 Expressive UI & Controls
- Clean, emoji-free Material 3 Expressive interface localized in **English, Turkish, and German** (including an interactive 5-chapter User Guide).
- **Custom Word Lists:** Add custom blocked words (supports `word = replacement` syntax for Substitute mode) and personal allowlist words.
- **Subtitles-Only Mode:** Optionally turn off web page text filtering to filter and mute video subtitles only.
- **Domain Whitelist & AI Exemptions:** Built-in exemptions for AI coding chats (ChatGPT, Claude, Gemini, OpenRouter), subdomain-aware site whitelist, and JSON export/import backup.

---

## 🚀 Installation

### Option A — Gecko Browsers (Desktop & Android 142+)
- **Add-ons Store (Listed):** Install directly from `https://addons.mozilla.org/en-US/firefox/addon/cleanwebfilter/` (packaged from [`releases/cleanweb-amo-public.zip`](releases/cleanweb-amo-public.zip)).
- **Temporary Local Load (Desktop):**
  1. Open `about:debugging#/runtime/this-firefox`.
  2. Click **Load Temporary Add-on...** and select [`cleanweb-firefox/manifest.json`](cleanweb-firefox/manifest.json).

### Option B — Chrome, Edge, Brave, Opera, Vivaldi (MV3)
1. Install from the Chrome Web Store once approved (Item ID `mnhobekafoooagcdcpjoafpiafhlgllj`), or clone this repo / extract [`releases/profanity-filter-extension.zip`](releases/profanity-filter-extension.zip).
2. For manual install, open `chrome://extensions` (or `edge://extensions` / `brave://extensions`), enable **Developer mode**, click **Load unpacked**, and select [`profanity-filter-extension/`](profanity-filter-extension/).

### Option C — iOS & iPadOS (Orion Browser)
> **Note:** Firefox for iOS does not support browser extensions due to iOS platform restrictions.

- **Orion Browser (iOS/iPadOS)** supports installing Chrome Web Store extensions directly. Use the **Chromium MV3** edition (**`CleanWeb Filter`**, [`releases/profanity-filter-extension.zip`](releases/profanity-filter-extension.zip)) rather than the Gecko MV2 package, as the MV3 build uses the standard `fetch`/`XHR` subtitle hook instead of Gecko-only `webRequest.filterResponseData`.
- *(Alternatively, macOS/iOS developers can wrap [`profanity-filter-extension/`](profanity-filter-extension/) as a Safari Web Extension via Xcode's `safari-web-extension-converter`.)*

### Option D — Advanced Profanity Filter (APF) Companion Config
1. Open APF Settings → **Config** → **Import**.
2. Import [`apf-settings.json`](apf-settings.json) to load the multilingual Unicode regex suite and allowlist.

---

## 📊 Benchmarks & Verification

All numbers below were measured on `v3.4.5` / `v2.4.4` using the built-in test suite and 10 full-length feature-film subtitle files across EN, DE, and TR.

### Accuracy (Head-to-Head)

| Benchmark Suite | Engine | Precision | Recall | FPR | F1 |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **240-Case Trilingual Suite** *(120 Clean / 120 Profane — EN/TR/DE/Tech/Obf)* | **CleanWeb `v3.4.5`** | **100.00%** | **100.00%** | **0.00%** | **1.0000** |
| 240-Case Trilingual Suite | APF + [`apf-settings.json`](apf-settings.json) | 88.19% | 93.33% | 12.50% | 0.9069 |
| 240-Case Trilingual Suite | APF Default (32 EN words) | 60.47% | 21.67% | 14.17% | 0.3190 |
| **100-Case Hard Evasion & Movie Suite** *(60 Profane / 40 FP Guards)* | **CleanWeb `v3.4.5`** | **100.00%** | **100.00%** | **0.00%** | **1.0000** |
| 100-Case Hard Evasion & Movie Suite | APF + [`apf-settings.json`](apf-settings.json) | 100.00% | 91.67% | 0.00% | 0.9565 |

### Real-World Movie Corpus & Performance

| Metric | Result | Notes |
| :--- | :---: | :--- |
| **10 Feature-Length Movies (EN/DE/TR)** | **24,085 cues · 2,770 hits** | **0** punctuation errors · **0** leaked profanity · **0** false positives |
| **10-Movie Throughput (Substitute)** | **278.8 ms** (`11.6 µs/cue`) | **86,382 cues/sec** (~28 ms per full 2-hour film) |
| **10-Movie Throughput (Clean/Remove)** | **213.8 ms** (`8.9 µs/cue`) | **112,673 cues/sec** (~21 ms per full 2-hour film) |
| **50 KB Clean Prose Throughput** | **2.16 ms** (`22.6 MB/s`) | 0 false positives |
| **17-Probe ReDoS Stress Suite (20k–50k chars)** | **9.39 ms** worst-case | `< 50 ms` gate (**109× faster** than APF Default's `1,027.7 ms`) |
| **Dense 4,000 Homoglyph Matches** | **51.7 ms** (Sub) / **58.8 ms** (Clean) | `O(N)` linear time |

---

## 🧪 Testing & Reproducible Builds

Requires **Node.js 20+** (for unit tests) and **Python 3** (for packaging). Zero external `npm` packages required.

```bash
# Run all 68 unit, integration, parity, i18n, ReDoS & APF validation tests
node --test cleanweb-firefox/tests/cleanweb.test.mjs

# Rebuild all 3 release ZIP archives into releases/
python scripts/build-zips.py
```

---

## 🔒 Privacy & Security

- **Zero Data Collection:** Runs 100% locally in your browser. Makes zero external network requests, sends zero analytics or telemetry, and declares `data_collection_permissions: { required: ["none"] }`.
- **Zero Build Obfuscation:** Every JS, HTML, and CSS file is plain, unminified, auditable source code.
- **Hardened DOM Safety:** Zero `eval()`, zero `Function()`, zero `innerHTML`/`outerHTML` writes, and fail-open timeout/size guards (`10 MB` cap) on subtitle stream interception.

---

## 📄 License

CleanWeb is **dual-licensed**:

- **Open source:** [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`). Free for personal use, research, and any project that publishes its complete source under AGPL-3.0, including network/SaaS use.
- **Commercial:** if you want to embed, rebrand, or host the code in a closed-source product or service, see [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).

Privacy policy: [PRIVACY.md](PRIVACY.md). Store listing images: [`store-assets/`](store-assets/).

Copyright (c) 2026 mmkaya-ui.

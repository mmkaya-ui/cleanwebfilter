# CleanWeb Filter – Privacy Policy

**Effective date:** 31 December 2026
**Applies to:** CleanWeb Filter for Chromium browsers (Manifest V3, v2.4.x) and CleanWeb for Gecko browsers (v3.4.x)
**Developer:** mmkaya-ui · https://github.com/mmkaya-ui/cleanwebfilter

## Summary

CleanWeb Filter does **not** collect, transmit, sell, or share any personal data. Everything runs locally in your browser.

## What the extension processes

- **Page text and video subtitles** on the pages you visit. They are scanned and modified locally, in memory, so that profanity can be replaced, removed, or masked and video audio can be muted. This text is never stored and never leaves your device.
- **YouTube subtitle data.** Subtitle responses are cleaned locally, and mute timings are calculated locally.

## What the extension stores

The following is saved only in your browser's local extension storage (`storage.local`) and never uploaded:

- Your settings (filter mode, languages, mute and buffer values, experimental options)
- Your custom blocked and allowed word lists
- Your domain whitelist
- A local counter of blocked words

You can export, import, or reset these settings at any time in the extension's Options page. Uninstalling the extension deletes them.

## What the extension does NOT do

- No analytics, telemetry, crash reporting, or tracking
- No advertising, no third-party SDKs, no remote code
- No external network requests of its own
- No collection of browsing history, personal information, credentials, or financial data
- No sale or transfer of data to third parties

## Permissions and why they are needed

| Permission | Purpose |
|---|---|
| Content script on all sites (`<all_urls>`) | Filter text and video subtitles on the pages you visit |
| Host access to `youtube.com` and `youtube-nocookie.com` | Read YouTube subtitle data to schedule precise audio muting |
| `storage` | Save your settings locally |
| `activeTab` | Show the current page's status and block count in the popup |

## Children's privacy

The extension collects no data from anyone, including children.

## Changes to this policy

Updates will be published in this file in the GitHub repository, with a new effective date.

## Contact

Open an issue at https://github.com/mmkaya-ui/cleanwebfilter/issues

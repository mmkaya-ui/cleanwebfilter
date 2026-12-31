// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb - Internationalization (TR / EN / DE)
 * Clean, emoji-free UI strings paired with Material Symbols Rounded SVG icons.
 */

const TRANSLATIONS = {
  tr: {
    // Popup Header & Status
    popup_title: 'CleanWeb',
    popup_subtitle: 'Akıllı İçerik Filtresi',
    badge_active: 'Aktif',
    badge_turbo: 'Turbo',
    badge_inactive: 'Duraklatıldı',
    badge_exempt: 'Muaf',
    filter_status_title: 'Koruma açık',
    filter_status_title_off: 'Koruma kapalı',
    filter_status_desc_on: 'TR · EN · DE bağlam duyarlı filtre çalışıyor',
    filter_status_desc_turbo: 'YouTube ağ katmanı kelime-bazlı susturma aktif',
    filter_status_desc_off: 'Tüm sitelerde filtreleme duraklatıldı',

    // Current Site Card
    section_site: 'Bu Site',
    site_loading: 'Sayfa yükleniyor...',
    site_local: 'Tarayıcı yerel sayfası',
    site_unsupported: 'Desteklenmeyen sayfa',
    ai_exclusion_notice: 'Yapay zeka istisna listesinde — kodlama akışı korunur',
    parent_whitelist_notice: 'Üst alan adı kuralıyla muaf:',
    disable_on_this_site: 'Bu sitede filtreyi kapat',
    disable_on_this_site_sub: 'Metin ve video ses filtresini bu alan adında durdur',

    // Stats
    stat_on_page: 'Bu sayfada',
    stat_total_blocked: 'Toplam engellenen',

    // Quick Controls
    section_quick: 'Hızlı Kontroller',
    pref_filter_mode: 'Filtreleme modu',
    mode_remove_short: 'Temizle',
    mode_censor_short: 'Sansürle',
    mode_substitute_short: 'Değiştir',
    pref_mute_audio: 'Videoda sesi kıs',
    pref_mute_audio_sub: 'Altyazı küfürlerinde sesi otomatik sustur',
    pref_preserve_first: 'İlk harfi koru',
    pref_preserve_first_sub: 'Örn. s*** veya f*** biçiminde göster',
    pref_censor_char: 'Maskeleme karakteri',
    censor_char_star: 'Yıldız (*)',
    censor_char_hash: 'Kare (#)',
    censor_char_dot: 'Nokta (•)',

    // Actions, Tooltips & Accessibility Labels
    btn_open_options: 'Gelişmiş Ayarlar',
    btn_rescan: 'Yeniden Tara',
    btn_user_manual: 'Kılavuz',
    title_user_manual: 'Kullanım kılavuzunu aç',
    title_options: 'Gelişmiş ayarları aç',
    title_switch_lang: 'Dili değiştir',
    footer_note: 'TR · EN · DE · Sıfır veri toplama',
    aria_lang_group: 'Dil seçimi',
    aria_master_toggle: 'CleanWeb korumasını aç veya kapat',
    aria_stats_section: 'İstatistikler',
    aria_site_toggle: 'Bu sitede filtreyi kapat',
    aria_filter_mode_group: 'Filtreleme modu',
    aria_preserve_first: 'İlk harfi koru',
    aria_censor_char_group: 'Maskeleme karakteri',
    aria_filter_page_text: 'Web sayfası metinlerini filtrele',
    aria_filter_lang_group: 'Aktif filtre dilleri',
    aria_mute_audio: 'Videoda sesi kıs',
    aria_unmute_delay: 'Sessizlik tamponu (milisaniye)',
    aria_exp_word_timing: 'Deneysel kelime zamanı tahminini aç veya kapat',
    aria_exp_before: 'Küfür öncesi susturma payı (milisaniye)',
    aria_exp_after: 'Küfür sonrası susturma payı (milisaniye)',

    // Options Header & Actions
    options_page_title: 'CleanWeb — Ayarlar',
    options_header_title: 'CleanWeb Ayarları',
    options_header_sub: 'Metin filtresi, video ses zamanlaması, özel kelimeler ve muafiyetler',
    btn_save_changes: 'Kaydet',
    toast_saved: 'Ayarlar kaydedildi',

    // Options Section 1: Filtering
    sec1_title: 'Filtreleme',
    sec1_mode_label: 'Filtreleme modu',
    sec1_mode_sub: 'Algılanan kelimelerin sayfada nasıl gizleneceği',
    sec1_preview_label: 'Önizleme',
    sec1_preview_removed: 'Tamamen kaldırılır',
    sec1_preview_sample_remove: '“Bu cümle tertemiz görünür.”',
    sec1_preview_sample_censor: '“Bu {mask} tertemiz görünür.”',
    sec1_preview_sample_substitute: '“Hadi oradan, bu cümle tertemiz görünür.”',
    sec1_preserve_label: 'İlk harfi koru',
    sec1_preserve_sub: 'Sansür modunda baş harfi görünür bırakır (örn. s***)',
    sec1_char_label: 'Sansür karakteri',
    sec1_char_sub: 'Maskelenen harflerin yerine konulacak simge',
    sec1_langs_label: 'Filtre dilleri',
    sec1_langs_sub: 'Hangi dil paketlerinin aktif olacağını seçin',
    lang_pack_tr: 'Türkçe',
    lang_pack_en: 'English',
    lang_pack_de: 'Deutsch',
    sec1_page_text_label: 'Web sayfası metinlerini filtrele',
    sec1_page_text_sub: 'Kapatılırsa yalnızca video altyazıları ve ses susturma çalışır',

    // Options Section 2: Video & Audio
    sec2_title: 'Video ve Ses',
    sec2_mute_label: 'Videolarda sesi kıs',
    sec2_mute_sub: 'YouTube, Netflix, Prime Video ve Disney+ altyazılarında sesi susturur',
    sec2_delay_label: 'Sessizlik tamponu',
    sec2_delay_sub: 'Altyazı veya kelime bittikten sonra son hecelerin sızmasını önleyen pay',
    sec2_exp_label: 'Kelime zamanı tahmini',
    sec2_exp_badge: 'Deneysel',
    sec2_exp_sub: 'Zaman damgalı altyazılarda (YouTube, HTML5) tüm cümle yerine kelimenin tahmini söyleniş anını susturur; TR/EN/DE konuşma ritmine uyum sağlar',
    sec2_exp_before_label: 'Öncesi tampon (Before)',
    sec2_exp_before_sub: 'Tahmini küfür anından kaç milisaniye önce ses kapatılsın',
    sec2_exp_after_label: 'Sonrası tampon (After)',
    sec2_exp_after_sub: 'Tahmini küfür bitiminden sonra kaç milisaniye daha sessiz kalsın',
    sec2_exp_timeline_title: '8 sn altyazı önizlemesi (00:30 – 00:38)',
    sec2_exp_timeline_stat: '{start} – {end} ({dur} sn / 8.0 sn)',

    // Options Section 3: Custom Words & Exemptions
    sec3_title: 'Özel Kurallar ve Muafiyetler',
    sec3_custom_block_label: 'Özel engellenen kelimeler',
    sec3_custom_block_sub: 'Yerleşik listeye ek olarak engellenecek kelimeler (Değiştir modu için isteğe bağlı: kelime = karşılık)',
    sec3_custom_block_placeholder: 'örn. spoiler veya spoiler = [gizli]',
    sec3_custom_block_empty: 'Henüz özel engellenen kelime yok',
    sec3_custom_allow_label: 'Özel izin verilen kelimeler',
    sec3_custom_allow_sub: 'CleanWeb tarafından asla engellenmeyecek kişisel istisna kelimeleri',
    sec3_custom_allow_placeholder: 'örn. özel terim veya ad',
    sec3_custom_allow_empty: 'Henüz özel izin verilen kelime yok',
    sec3_invalid_word: 'En az 2 karakterli geçerli bir kelime girin (en fazla 48 karakter)',
    sec3_duplicate_word: 'Bu kelime zaten listede',
    sec3_word_limit: 'En fazla 200 özel kelime eklenebilir',
    sec3_remove_word: 'Kelimeyi kaldır',
    sec3_ai_label: 'Yapay zeka platformları',
    sec3_ai_sub: 'Kod ve diyalog akışını korumak için otomatik muaftır',
    sec3_whitelist_label: 'Özel alan adı beyaz listesi',
    sec3_whitelist_sub: 'Filtrelemenin devre dışı bırakılacağı alan adları (alt alan adlarını da kapsar)',
    sec3_input_placeholder: 'örn. github.com',
    sec3_btn_add: 'Ekle',
    sec3_whitelist_empty: 'Henüz özel alan adı eklenmedi',
    sec3_invalid_domain: 'Geçerli bir alan adı girin (örn. example.com)',
    sec3_duplicate_domain: 'Bu alan adı zaten listede',
    sec3_remove_domain: 'Kaldır',

    // Options Section 4: Backup & Reset
    sec4_title: 'Yedekleme ve Sıfırlama',
    sec4_backup_label: 'Ayarları dışa veya içe aktar',
    sec4_backup_sub: 'Beyaz listenizi, özel kelimelerinizi ve ses tamponlarınızı cihazlar arasında taşıyın',
    sec4_btn_export: 'Dışa Aktar (JSON)',
    sec4_btn_import: 'İçe Aktar',
    sec4_btn_reset: 'Varsayılana Sıfırla',
    sec4_btn_reset_confirm: 'Onaylamak için tekrar dokun',
    toast_exported: 'Ayarlar JSON olarak dışa aktarıldı',
    toast_imported: 'Ayarlar içe aktarıldı ve kaydedildi',
    toast_import_error: 'Geçersiz ayar dosyası (JSON)',
    toast_reset: 'Varsayılan ayarlara dönüldü',

    // User Manual Dialog (5 chapters)
    modal_manual_title: 'CleanWeb Kullanım Kılavuzu',
    modal_close: 'Kapat',

    manual_ch1_title: '1. Üç Katmanlı Sıfır-Takılmalı Motor',
    manual_ch1_desc: 'CleanWeb, web sayfalarındaki metinleri ve video altyazılarını TR, EN ve DE dillerinde bağlam farkındalığıyla filtreler. @kullanıcıAdı, kod editörleri, URL’ler, e-postalar ve güvenli kelimeler (ör. öfke, Gott, kaşarlı tost, gotten) korunur.',
    manual_ch1_tier1_title: 'Katman 1 — YouTube Turbo (Ağ Katmanı):',
    manual_ch1_tier1_desc: 'YouTube altyazı akışını (json3, srv3, WebVTT) ekrana çizilmeden temizler; otomatik altyazılarda kelime-bazlı zaman damgalarıyla milisaniyelik ses susturma uygular ve oynatıcıda sıfır DOM yükü oluşturur.',
    manual_ch1_tier2_title: 'Katman 2 & 3 — HTML5 TextTrack ve Akıllı DOM:',
    manual_ch1_tier2_desc: 'HTML5 altyazı izlerini (VTTCue) ve Netflix, Prime Video, Disney+ gibi oynatıcıların altyazı katmanlarını anlık olarak temizler ve sesi susturur.',

    manual_ch2_title: '2. Metin Modları, Dil Paketleri ve Özel Kelimeler',
    manual_ch2_remove_title: 'Temizle, Sansürle ve Değiştir:',
    manual_ch2_remove_desc: 'Temizle modu kelimeyi bağlamsal artık sözcüklerle birlikte çıkarır; Sansürle *, # veya • ile maskeler; Değiştir modu ise TR/EN/DE dil bilgisine uyumlu temiz karşılıklar koyar (ör. s***ecekmişsin → mahvedecekmişsin, g***ündekileri → arkandakileri).',
    manual_ch2_custom_title: 'Dil Paketleri, Sayfa Filtresi ve Özel Kelimeler:',
    manual_ch2_custom_desc: 'TR, EN veya DE dil paketlerini tek tek açıp kapatabilir, yalnızca video altyazıları için web sayfası filtresini kapatabilir ve kendi engellenen/izin verilen kelimelerinizi ekleyebilirsiniz.',

    manual_ch3_title: '3. Video Ses Susturma ve Standart Tampon',
    manual_ch3_desc: 'Altyazıda küfür algılandığında video sesi anında kısılır ve süre bitiminde kullanıcının önceki ses durumu korunarak geri açılır. Standart sessizlik tamponu (0–400 ms) anlık uygulanır.',

    manual_ch4_title: '4. Deneysel Kelime Zamanı Tahmini',
    manual_ch4_desc: 'Açık olduğunda: (1) YouTube otomatik altyazılarında kesin kelime zaman damgalarını koruyup Öncesi/Sonrası tamponlarınızı uygular; (2) manuel YouTube veya HTML5 VTTCue altyazılarında cümle süresi, TR/EN/DE konuşma ritmi, hece sayısı ve noktalama duraksamalarıyla yalnızca küfrün tahmini söyleniş anını susturur; (3) bitiş zamanı bilinmeyen DOM-only oynatıcılarda güvenle tam cümle susturmaya döner.',

    manual_ch5_title: '5. Muafiyetler, Yedekleme ve Gizlilik',
    manual_ch5_desc: 'ChatGPT, Claude, Gemini ve OpenRouter otomatik muaftır. Özel alan adı kuralları alt alan adlarını da kapsar. Ayarlarınızı JSON olarak yedekleyip başka cihaza aktarabilirsiniz. CleanWeb sıfır veri toplar ve %100 yerel çalışır.'
  },

  en: {
    // Popup Header & Status
    popup_title: 'CleanWeb',
    popup_subtitle: 'Smart Content Filter',
    badge_active: 'Active',
    badge_turbo: 'Turbo',
    badge_inactive: 'Paused',
    badge_exempt: 'Exempt',
    filter_status_title: 'Protection on',
    filter_status_title_off: 'Protection off',
    filter_status_desc_on: 'Context-aware TR · EN · DE filter is active',
    filter_status_desc_turbo: 'YouTube network-layer word muting active',
    filter_status_desc_off: 'Filtering is paused across all websites',

    // Current Site Card
    section_site: 'Current Site',
    site_loading: 'Loading page...',
    site_local: 'Browser internal page',
    site_unsupported: 'Unsupported page',
    ai_exclusion_notice: 'In AI platform exemption list — coding workflow preserved',
    parent_whitelist_notice: 'Exempt via parent domain:',
    disable_on_this_site: 'Disable on this site',
    disable_on_this_site_sub: 'Pause text and video audio filtering on this domain',

    // Stats
    stat_on_page: 'On this page',
    stat_total_blocked: 'Total blocked',

    // Quick Controls
    section_quick: 'Quick Controls',
    pref_filter_mode: 'Filter mode',
    mode_remove_short: 'Clean',
    mode_censor_short: 'Censor',
    mode_substitute_short: 'Substitute',
    pref_mute_audio: 'Mute video audio',
    pref_mute_audio_sub: 'Automatically silence profanity in video captions',
    pref_preserve_first: 'Preserve first letter',
    pref_preserve_first_sub: 'Display as s*** or f*** in censor mode',
    pref_censor_char: 'Mask character',
    censor_char_star: 'Asterisk (*)',
    censor_char_hash: 'Hash (#)',
    censor_char_dot: 'Dot (•)',

    // Actions, Tooltips & Accessibility Labels
    btn_open_options: 'Advanced Settings',
    btn_rescan: 'Rescan Page',
    btn_user_manual: 'Guide',
    title_user_manual: 'Open user guide',
    title_options: 'Open advanced settings',
    title_switch_lang: 'Switch language',
    footer_note: 'TR · EN · DE · Zero data collection',
    aria_lang_group: 'Language selection',
    aria_master_toggle: 'Toggle CleanWeb protection',
    aria_stats_section: 'Statistics',
    aria_site_toggle: 'Disable filter on this site',
    aria_filter_mode_group: 'Filter mode',
    aria_preserve_first: 'Preserve first letter',
    aria_censor_char_group: 'Mask character',
    aria_filter_page_text: 'Filter web page text',
    aria_filter_lang_group: 'Active filter languages',
    aria_mute_audio: 'Mute video audio',
    aria_unmute_delay: 'Unmute delay buffer in milliseconds',
    aria_exp_word_timing: 'Toggle experimental word-time muting',
    aria_exp_before: 'Pre-word mute buffer in milliseconds',
    aria_exp_after: 'Post-word mute buffer in milliseconds',

    // Options Header & Actions
    options_page_title: 'CleanWeb — Settings',
    options_header_title: 'CleanWeb Settings',
    options_header_sub: 'Text filtering, video audio timing, custom words, and exemptions',
    btn_save_changes: 'Save',
    toast_saved: 'Settings saved',

    // Options Section 1: Filtering
    sec1_title: 'Filtering',
    sec1_mode_label: 'Filter mode',
    sec1_mode_sub: 'Choose how detected profanity is handled on pages',
    sec1_preview_label: 'Preview',
    sec1_preview_removed: 'Removed cleanly',
    sec1_preview_sample_remove: '“This sentence stays clean.”',
    sec1_preview_sample_censor: '“This {mask} stays clean.”',
    sec1_preview_sample_substitute: '“Screw that, this sentence stays clean.”',
    sec1_preserve_label: 'Preserve first letter',
    sec1_preserve_sub: 'Keep the initial character visible in censor mode (e.g. s***)',
    sec1_char_label: 'Censor character',
    sec1_char_sub: 'Symbol used to mask filtered letters',
    sec1_langs_label: 'Filter languages',
    sec1_langs_sub: 'Choose which built-in language rule packs are active',
    lang_pack_tr: 'Türkçe',
    lang_pack_en: 'English',
    lang_pack_de: 'Deutsch',
    sec1_page_text_label: 'Filter web page text',
    sec1_page_text_sub: 'Turn off to filter and mute video subtitles only',

    // Options Section 2: Video & Audio
    sec2_title: 'Video & Audio',
    sec2_mute_label: 'Mute audio in videos',
    sec2_mute_sub: 'Silences playback on YouTube, Netflix, Prime Video, and Disney+ captions',
    sec2_delay_label: 'Unmute delay buffer',
    sec2_delay_sub: 'Hold time after a word or caption ends to block trailing syllables',
    sec2_exp_label: 'Word-time estimation',
    sec2_exp_badge: 'Experimental',
    sec2_exp_sub: 'Mutes only the estimated spoken moment inside timed cues (YouTube, HTML5) with TR/EN/DE speech-timing profiles',
    sec2_exp_before_label: 'Before buffer',
    sec2_exp_before_sub: 'Milliseconds before the estimated word start to begin muting',
    sec2_exp_after_label: 'After buffer',
    sec2_exp_after_sub: 'Milliseconds after the estimated word end to keep muting',
    sec2_exp_timeline_title: '8s cue preview (00:30 – 00:38)',
    sec2_exp_timeline_stat: '{start} – {end} ({dur}s / 8.0s)',

    // Options Section 3: Custom Words & Exemptions
    sec3_title: 'Custom Rules & Exemptions',
    sec3_custom_block_label: 'Custom blocked words',
    sec3_custom_block_sub: 'Extra words to filter & mute (optional for Substitute mode: word = replacement)',
    sec3_custom_block_placeholder: 'e.g. spoiler or spoiler = [hidden]',
    sec3_custom_block_empty: 'No custom blocked words yet',
    sec3_custom_allow_label: 'Custom allowed words',
    sec3_custom_allow_sub: 'Personal allowlist words that CleanWeb will never filter or mute',
    sec3_custom_allow_placeholder: 'e.g. technical term or name',
    sec3_custom_allow_empty: 'No custom allowed words yet',
    sec3_invalid_word: 'Enter a valid word (2–48 characters)',
    sec3_duplicate_word: 'Word is already in the list',
    sec3_word_limit: 'Maximum of 200 custom words reached',
    sec3_remove_word: 'Remove word',
    sec3_ai_label: 'AI platforms',
    sec3_ai_sub: 'Automatically excluded to protect coding and research workflows',
    sec3_whitelist_label: 'Custom domain whitelist',
    sec3_whitelist_sub: 'Domains where filtering is disabled (includes subdomains)',
    sec3_input_placeholder: 'e.g. github.com',
    sec3_btn_add: 'Add',
    sec3_whitelist_empty: 'No custom domains added yet',
    sec3_invalid_domain: 'Enter a valid domain name (e.g. example.com)',
    sec3_duplicate_domain: 'Domain is already in the whitelist',
    sec3_remove_domain: 'Remove',

    // Options Section 4: Backup & Reset
    sec4_title: 'Backup & Reset',
    sec4_backup_label: 'Export or import settings',
    sec4_backup_sub: 'Move your whitelist, custom words, and audio buffer settings across devices',
    sec4_btn_export: 'Export JSON',
    sec4_btn_import: 'Import',
    sec4_btn_reset: 'Reset Defaults',
    sec4_btn_reset_confirm: 'Tap again to confirm',
    toast_exported: 'Settings exported as JSON',
    toast_imported: 'Settings imported and saved',
    toast_import_error: 'Invalid settings file (JSON)',
    toast_reset: 'Default settings restored',

    // User Manual Dialog (5 chapters)
    modal_manual_title: 'CleanWeb User Guide',
    modal_close: 'Close',

    manual_ch1_title: '1. Three-Tier Zero-Stutter Engine',
    manual_ch1_desc: 'CleanWeb filters web pages and video subtitles across Turkish, English, and German with context awareness. @handles, code editors, URLs, emails, and safe words (such as öfke, Gott, kaşarlı tost, gotten) are preserved.',
    manual_ch1_tier1_title: 'Tier 1 — YouTube Turbo (Network Layer):',
    manual_ch1_tier1_desc: 'Cleans YouTube timedtext streams (json3, srv3, WebVTT) before rendering and mutes audio at millisecond word-level precision on auto-captions with zero DOM scanning inside the player.',
    manual_ch1_tier2_title: 'Tier 2 & 3 — HTML5 TextTrack & Smart DOM:',
    manual_ch1_tier2_desc: 'Monitors native HTML5 TextTracks (VTTCue) and site-profiled caption containers on Netflix, Prime Video, Disney+, and other players.',

    manual_ch2_title: '2. Filter Modes, Language Packs & Custom Words',
    manual_ch2_remove_title: 'Clean, Censor & Substitute:',
    manual_ch2_remove_desc: 'Clean removes profanity along with dangling context words (e.g. "f*** her" / "what the f***"); Censor masks with *, #, or •; Substitute swaps in natural TR/EN/DE clean wording with grammar and case awareness.',
    manual_ch2_custom_title: 'Language Packs, Page Text & Custom Rules:',
    manual_ch2_custom_desc: 'Toggle TR, EN, or DE rule packs independently, switch off web page text filtering for video-subtitles-only mode, and add your own custom blocked or allowed words.',

    manual_ch3_title: '3. Video Audio Muting & Standard Buffer',
    manual_ch3_desc: 'Mutes video audio during detected subtitle profanity and restores your previous mute state afterward. Standard unmute delay buffer (0–400 ms) applies live without reloading.',

    manual_ch4_title: '4. Experimental Word-Time Estimation',
    manual_ch4_desc: 'When enabled: (1) YouTube auto-captions keep their exact per-word ASR timestamps padded by your Before/After buffers; (2) manual YouTube and HTML5 VTTCue captions estimate the spoken window using cue duration, TR/EN/DE speech-timing profiles, syllable weight, and punctuation pauses; (3) DOM-only players without an end timestamp safely fall back to full-sentence muting.',

    manual_ch5_title: '5. Exemptions, Backup & Privacy',
    manual_ch5_desc: 'ChatGPT, Claude, Gemini, and OpenRouter are excluded automatically. Custom whitelist entries match subdomains as well. Export/import JSON to move settings across devices. CleanWeb collects zero data and runs 100% locally.'
  },

  de: {
    // Popup Header & Status
    popup_title: 'CleanWeb',
    popup_subtitle: 'Intelligenter Inhaltsfilter',
    badge_active: 'Aktiv',
    badge_turbo: 'Turbo',
    badge_inactive: 'Pausiert',
    badge_exempt: 'Ausgenommen',
    filter_status_title: 'Schutz aktiv',
    filter_status_title_off: 'Schutz aus',
    filter_status_desc_on: 'Kontextbewusster TR · EN · DE Filter läuft',
    filter_status_desc_turbo: 'YouTube Netzwerk-Wortstummschaltung aktiv',
    filter_status_desc_off: 'Filterung ist auf allen Websites pausiert',

    // Current Site Card
    section_site: 'Aktuelle Website',
    site_loading: 'Seite wird geladen...',
    site_local: 'Interne Browserseite',
    site_unsupported: 'Nicht unterstützte Seite',
    ai_exclusion_notice: 'In der KI-Ausnahmeliste — Programmier-Workflow bleibt geschützt',
    parent_whitelist_notice: 'Über Hauptdomain ausgenommen:',
    disable_on_this_site: 'Auf dieser Seite deaktivieren',
    disable_on_this_site_sub: 'Text- und Videotonfilter auf dieser Domain pausieren',

    // Stats
    stat_on_page: 'Auf dieser Seite',
    stat_total_blocked: 'Insgesamt blockiert',

    // Quick Controls
    section_quick: 'Schnellsteuerung',
    pref_filter_mode: 'Filtermodus',
    mode_remove_short: 'Entfernen',
    mode_censor_short: 'Zensieren',
    mode_substitute_short: 'Ersetzen',
    pref_mute_audio: 'Videoton stummschalten',
    pref_mute_audio_sub: 'Ton bei Schimpfwörtern in Untertiteln automatisch stumm schalten',
    pref_preserve_first: 'Ersten Buchstaben behalten',
    pref_preserve_first_sub: 'Im Zensurmodus z. B. als s*** oder f*** anzeigen',
    pref_censor_char: 'Maskierungszeichen',
    censor_char_star: 'Stern (*)',
    censor_char_hash: 'Raute (#)',
    censor_char_dot: 'Punkt (•)',

    // Actions, Tooltips & Accessibility Labels
    btn_open_options: 'Erweiterte Einstellungen',
    btn_rescan: 'Neu scannen',
    btn_user_manual: 'Anleitung',
    title_user_manual: 'Benutzerhandbuch öffnen',
    title_options: 'Erweiterte Einstellungen öffnen',
    title_switch_lang: 'Sprache wechseln',
    footer_note: 'TR · EN · DE · Keine Datenerfassung',
    aria_lang_group: 'Sprachauswahl',
    aria_master_toggle: 'CleanWeb-Schutz ein- oder ausschalten',
    aria_stats_section: 'Statistiken',
    aria_site_toggle: 'Filter auf dieser Seite deaktivieren',
    aria_filter_mode_group: 'Filtermodus',
    aria_preserve_first: 'Ersten Buchstaben behalten',
    aria_censor_char_group: 'Maskierungszeichen',
    aria_filter_page_text: 'Webseitentexte filtern',
    aria_filter_lang_group: 'Aktive Filtersprachen',
    aria_mute_audio: 'Videoton stummschalten',
    aria_unmute_delay: 'Verzögerungspuffer in Millisekunden',
    aria_exp_word_timing: 'Experimentelle Wortzeit-Schätzung umschalten',
    aria_exp_before: 'Vorlaufpuffer vor dem Wort in Millisekunden',
    aria_exp_after: 'Nachlaufpuffer nach dem Wort in Millisekunden',

    // Options Header & Actions
    options_page_title: 'CleanWeb — Einstellungen',
    options_header_title: 'CleanWeb-Einstellungen',
    options_header_sub: 'Textfilter, Videoton-Timing, eigene Wörter und Ausnahmen',
    btn_save_changes: 'Speichern',
    toast_saved: 'Einstellungen gespeichert',

    // Options Section 1: Filtering
    sec1_title: 'Filterung',
    sec1_mode_label: 'Filtermodus',
    sec1_mode_sub: 'Wie erkannte Schimpfwörter auf Seiten behandelt werden',
    sec1_preview_label: 'Vorschau',
    sec1_preview_removed: 'Sauber entfernt',
    sec1_preview_sample_remove: '„Dieser Satz bleibt sauber.“',
    sec1_preview_sample_censor: '„Dieses {mask} bleibt sauber.“',
    sec1_preview_sample_substitute: '„Vergiss es, dieser Satz bleibt sauber.“',
    sec1_preserve_label: 'Ersten Buchstaben behalten',
    sec1_preserve_sub: 'Lässt im Zensurmodus den Anfangsbuchstaben sichtbar (z. B. s***)',
    sec1_char_label: 'Zensurzeichen',
    sec1_char_sub: 'Symbol zum Maskieren gefilterter Buchstaben',
    sec1_langs_label: 'Filtersprachen',
    sec1_langs_sub: 'Wählen Sie, welche eingebauten Sprachpakete aktiv sind',
    lang_pack_tr: 'Türkçe',
    lang_pack_en: 'English',
    lang_pack_de: 'Deutsch',
    sec1_page_text_label: 'Webseitentexte filtern',
    sec1_page_text_sub: 'Deaktivieren, um ausschließlich Videountertitel und Ton zu filtern',

    // Options Section 2: Video & Audio
    sec2_title: 'Video & Audio',
    sec2_mute_label: 'Ton in Videos stummschalten',
    sec2_mute_sub: 'Schaltet den Ton bei Untertiteln auf YouTube, Netflix, Prime Video und Disney+ stumm',
    sec2_delay_label: 'Nachlaufpuffer (Standard)',
    sec2_delay_sub: 'Haltezeit nach Wort- oder Untertitelende gegen hörbare Endsilben',
    sec2_exp_label: 'Wortzeit-Schätzung',
    sec2_exp_badge: 'Experimentell',
    sec2_exp_sub: 'Schaltet bei zeitgestempelten Untertiteln (YouTube, HTML5) nur das geschätzte Wort statt des ganzen Satzes stumm — mit TR/EN/DE-Sprachprofilen',
    sec2_exp_before_label: 'Vorlaufpuffer (Before)',
    sec2_exp_before_sub: 'Millisekunden vor dem geschätzten Wortbeginn stummschalten',
    sec2_exp_after_label: 'Nachlaufpuffer (After)',
    sec2_exp_after_sub: 'Millisekunden nach dem geschätzten Wortende stumm bleiben',
    sec2_exp_timeline_title: '8-Sek.-Untertitelvorschau (00:30 – 00:38)',
    sec2_exp_timeline_stat: '{start} – {end} ({dur} s / 8.0 s)',

    // Options Section 3: Custom Words & Exemptions
    sec3_title: 'Eigene Regeln & Ausnahmen',
    sec3_custom_block_label: 'Eigene blockierte Wörter',
    sec3_custom_block_sub: 'Zusätzliche Wörter zum Filtern & Stummschalten (optional für Ersetzen: Wort = Ersatz)',
    sec3_custom_block_placeholder: 'z. B. Spoiler oder Spoiler = [verborgen]',
    sec3_custom_block_empty: 'Noch keine eigenen blockierten Wörter',
    sec3_custom_allow_label: 'Eigene erlaubte Wörter',
    sec3_custom_allow_sub: 'Persönliche Ausnahmeliste — diese Wörter werden niemals gefiltert',
    sec3_custom_allow_placeholder: 'z. B. Fachbegriff oder Name',
    sec3_custom_allow_empty: 'Noch keine eigenen erlaubten Wörter',
    sec3_invalid_word: 'Bitte ein gültiges Wort eingeben (2–48 Zeichen)',
    sec3_duplicate_word: 'Dieses Wort steht bereits in der Liste',
    sec3_word_limit: 'Maximal 200 eigene Wörter möglich',
    sec3_remove_word: 'Wort entfernen',
    sec3_ai_label: 'KI-Plattformen',
    sec3_ai_sub: 'Automatisch ausgenommen, um Code und Chats nicht zu stören',
    sec3_whitelist_label: 'Eigene Domain-Whitelist',
    sec3_whitelist_sub: 'Domains, auf denen die Filterung deaktiviert bleibt (inkl. Subdomains)',
    sec3_input_placeholder: 'z. B. github.com',
    sec3_btn_add: 'Hinzufügen',
    sec3_whitelist_empty: 'Noch keine eigenen Domains hinzugefügt',
    sec3_invalid_domain: 'Bitte eine gültige Domain eingeben (z. B. example.com)',
    sec3_duplicate_domain: 'Diese Domain ist bereits in der Whitelist',
    sec3_remove_domain: 'Entfernen',

    // Options Section 4: Backup & Reset
    sec4_title: 'Sicherung & Zurücksetzen',
    sec4_backup_label: 'Einstellungen exportieren oder importieren',
    sec4_backup_sub: 'Übertragen Sie Whitelist, eigene Wörter und Audiopuffer als JSON zwischen Geräten',
    sec4_btn_export: 'JSON exportieren',
    sec4_btn_import: 'Importieren',
    sec4_btn_reset: 'Zurücksetzen',
    sec4_btn_reset_confirm: 'Erneut tippen zum Bestätigen',
    toast_exported: 'Einstellungen als JSON exportiert',
    toast_imported: 'Einstellungen importiert und gespeichert',
    toast_import_error: 'Ungültige Einstellungsdatei (JSON)',
    toast_reset: 'Standardeinstellungen wiederhergestellt',

    // User Manual Dialog (5 chapters)
    modal_manual_title: 'CleanWeb Benutzerhandbuch',
    modal_close: 'Schließen',

    manual_ch1_title: '1. Dreistufige Engine ohne Ruckeln',
    manual_ch1_desc: 'CleanWeb filtert Webseiten und Videountertitel auf Türkisch, Englisch und Deutsch mit Kontexterkennung. @Handles, Code-Editoren, URLs, E-Mails sowie harmlose Wörter (z. B. Gott, d***, A** 100 mg, öfke, gotten) bleiben unberührt.',
    manual_ch1_tier1_title: 'Stufe 1 — YouTube Turbo (Netzwerkschicht):',
    manual_ch1_tier1_desc: 'Bereinigt YouTube-Untertitelströme (json3, srv3, WebVTT) noch vor der Anzeige und schaltet den Ton bei automatischen Untertiteln wortgenau auf Millisekundenebene stumm — ganz ohne DOM-Scans im Player.',
    manual_ch1_tier2_title: 'Stufe 2 & 3 — HTML5 TextTrack & Smart DOM:',
    manual_ch1_tier2_desc: 'Überwacht native HTML5-TextTracks (VTTCue) sowie plattformspezifische Untertitel-Container auf Netflix, Prime Video, Disney+ und weiteren Playern.',

    manual_ch2_title: '2. Filtermodi, Sprachpakete & Eigene Wörter',
    manual_ch2_remove_title: 'Entfernen, Zensieren & Ersetzen:',
    manual_ch2_remove_desc: '„Entfernen“ löscht Schimpfwörter samt überflüssiger Begleitwörter (z. B. „F*** dich!“ / „Ach du Sch***,“); „Zensieren“ maskiert mit *, # oder •; „Ersetzen“ tauscht grammatikalisch passend in TR/EN/DE (z. B. Ar***loch → Ekel, Sch*** → Mist).',
    manual_ch2_custom_title: 'Sprachpakete, Seitentext & Eigene Listen:',
    manual_ch2_custom_desc: 'Aktivieren oder deaktivieren Sie TR, EN und DE einzeln, schalten Sie den Webseitentext-Filter für den reinen Videomodus aus und pflegen Sie eigene Block- oder Erlaubnislisten.',

    manual_ch3_title: '3. Videoton-Stummschaltung & Standardpuffer',
    manual_ch3_desc: 'Erkennt ein Untertitel ein Schimpfwort, wird der Videoton sofort stummgeschaltet und anschließend Ihr vorheriger Stummschalt-Status wiederhergestellt. Änderungen am Puffer (0–400 ms) wirken live ohne Neuladen.',

    manual_ch4_title: '4. Experimentelle Wortzeit-Schätzung',
    manual_ch4_desc: 'Im aktivierten Zustand: (1) Bei automatischen YouTube-Untertiteln bleiben die exakten ASR-Wortzeiten erhalten und werden um Vorlauf-/Nachlaufpuffer erweitert; (2) bei manuellen YouTube- oder HTML5-VTTCue-Untertiteln schätzt CleanWeb anhand von Cue-Dauer, TR/EN/DE-Sprachprofilen, Silbengewicht und Satzpausen nur das einzelne Wort; (3) bei reinen DOM-Playern ohne Endzeit greift sicher die Satz-Stummschaltung.',

    manual_ch5_title: '5. Ausnahmen, Sicherung & Datenschutz',
    manual_ch5_desc: 'ChatGPT, Claude, Gemini und OpenRouter sind automatisch ausgenommen. Eigene Whitelist-Einträge gelten auch für Subdomains. Einstellungen lassen sich per JSON sichern und übertragen. CleanWeb sammelt keinerlei Daten und arbeitet 100 % lokal.'
  }
};

function getStoredLanguage() {
  const shared = typeof CleanWebShared !== 'undefined' ? CleanWebShared : null;
  const fallback = shared ? shared.detectDefaultLanguage() : 'en';
  if (!shared || !shared.extApi) return Promise.resolve(fallback);
  return shared.extApi.storageGet(['language']).then((res) => {
    const lang = res && res.language;
    return (lang === 'tr' || lang === 'en' || lang === 'de') ? lang : fallback;
  });
}

function saveLanguage(lang) {
  const shared = typeof CleanWebShared !== 'undefined' ? CleanWebShared : null;
  if (!shared || !shared.extApi) return Promise.resolve();
  return shared.extApi.storageSet({ language: lang });
}

function t(key, lang = 'tr') {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en || TRANSLATIONS.tr;
  return dict[key] || (TRANSLATIONS.en && TRANSLATIONS.en[key]) || (TRANSLATIONS.tr && TRANSLATIONS.tr[key]) || key;
}

function applyI18n(lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const text = t(key, lang);
    if (text) el.textContent = text;
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    const text = t(key, lang);
    if (text) el.placeholder = text;
  });

  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    const text = t(key, lang);
    if (text) {
      el.title = text;
      el.setAttribute('aria-label', text);
    }
  });

  document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria-label');
    const text = t(key, lang);
    if (text) {
      el.setAttribute('aria-label', text);
    }
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TRANSLATIONS, t, getStoredLanguage, saveLanguage, applyI18n };
}

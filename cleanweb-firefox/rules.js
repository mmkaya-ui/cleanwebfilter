// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb Profanity Filter Engine (TR/EN/DE/Leetspeak/Subtitles)
 */

const ALLOWLIST = [
  'ankara', 'architektur', 'assassin', 'bokeh', 'bokmål', 'boksör', 'cocktail', 'dickens',
  'dölleme', 'döllenme', 'dölyatağı', 'dölüt', 'fickle', 'fickleness', 'fukara', 'fukuoka', 'fukushima',
  'göteborg', 'götter', 'göttin', 'göttingen', 'göttlich', 'götürmek', 'götze', 'kakadu', 'mishit', 'müsait',
  'piçuta', 'pustel', 'pusteln', 'pustular', 'pustule', 'pustules', 'pussycat', 'pussywillow',
  'scunthorpe', 'shiitake', 'shitake', 'shittim', 'sikke', 'sikkim', 'skim'
];

const ALLOWLIST_SET = new Set(ALLOWLIST);

// Unicode word boundaries (TR/DE/EN + @handle, email, snake_case & file ext)
const _LCLASS = '\\p{L}\\p{M}\\p{N}';
const _LONLY = '\\p{L}\\p{M}';
const _LB = `(?<![${_LCLASS}@]|[${_LCLASS}]_|[${_LCLASS}_]\\.)`;
const _RB = `(?![${_LCLASS}]|_[${_LCLASS}]|\\.(?:com|org|net|io|dev|edu|gov|tr|de|uk|co|app|gg|me|tv|js|ts|py|png|jpe?g|gif|svg|webp|pdf|html|css|json)(?![${_LCLASS}]))`;
const _S = '[._*-]?';
const _SN = '[._-]?';
const _HS = '[ \\t._*-]+';
const _SEP = '[ \\t._*/-]+';
const _TR = '[a-zçğıöşüİ]';
const _DE = '[a-zäöüß]';
const _TR_FAM_SUF = '(?:n|n[ıiİ]|na|ne|n[ıiİ]n|n[ıiİ]z|s[ıiİ]n[ıiİ]|s[ıiİ]na|s[ıiİ]ne|s[ıiİ]n[ıiİ]n|m[ıiİ]|m[ıiİ]z|y[ıiİ]|ya|ye|s[ıiİ]|[ıiİuü]|[ıiİuü]n|[ıiİuü]n[ıiİuü]|[ıiİuü]n[ae]|lar[ıiİ]?n?[aıiİ]?|ler[iİ]?n?[eiİ]?)?';
const _TR_OFFSPRING = `(?:[ \\t]+(?:[cç][o0][cç][uü][ğgklr]${_TR}*|evla[dt]${_TR}*|d[öo]l${_TR}*))?`;

const PROFANITY_PATTERNS = [
  // 1. TR_CORE_1
  `${_LB}(?:` + [
    `(?:yedi\\s+)?(?:(?:ana|anne|baba|bac[ıiİ]|ebe|s[üu]lale|ecda[dt]|cedd|avra[dt]|z[üu]rriyet|cibilliyet|feri[sş]tah|soy|sop)${_TR_FAM_SUF}\\s+){1,2}` +
      `(?:s[iİ1!*]+k(?!ke|let|lon|kim|[iİ]n[t]|[ıiİ]c[ıiİ])${_TR}*|` +
      `sk(?:er|ey|[iİ]m|t[iİ])${_TR}*|` +
      `z[iıİ1!*]+k${_TR}*|` +
      `g[öo0*]+t+(?!ür|ur|ünç|unc|ebek)${_TR}*(?:\\s+(?:k[o0][yd]|s[o0]k|[çc]ak)${_TR}*)?|` +
      `[@a4]+m+[ıiİ1!*]+(?:n${_TR}*|(?![${_LONLY}]))(?:\\s+(?:k[o0][yd]|s[o0]k|[çc]ak)${_TR}*)?|` +
      `k[o0]y?(?:ay[ıiİ]m|[ıiİ]m|[uü]m|ar[ıiİ]m|du[ğg]?um)${_TR}*|` +
      `s[o0]k(?:ay[ıiİ]m|[ıiİ]m|[uü]m|ar[ıiİ]m|tu[ğg]?um)${_TR}*|` +
      `[çc]ak(?:ay[ıiİ]m|ar[ıiİ]m|t[ıiİ][ğg][ıiİ]m)${_TR}*|` +
      `sat(?:ay[ıiİ]m|ar[ıiİ]m|t[ıiİ][ğg][ıiİ]m)${_TR}*|` +
      `(?:a[ğg]z[ıiİ]na\\s+)?s[ıiİ1!*]+[çc](?:ay[ıiİ]m|ar[ıiİ]m|t[ıiİ][ğg][ıiİ]m)${_TR}*)` + _TR_OFFSPRING,
    `(?:anan[ıiİ]|an[ae]n[ıiİ]?|bac[ıiİ]n[ıiİ]|ebeni|avrad[ıiİ]n[ıiİ]|kar[ıiİ]n[ıiİ]|s[üu]laleni)(?:s[iİ1!*]+k(?:er|ey|t|[iİ]m)|koy(?:ay[ıiİ]m|[ıiİ]m|du)|sok(?:ay[ıiİ]m|[ıiİ]m|tu))${_TR}*` + _TR_OFFSPRING,
    `(?:a[ğg]z[ıiİ]na\\s+s[ıiİ1!*]+[çc]${_TR}*|` +
      `sok(?:ar[ıiİ]m|ay[ıiİ]m|tu[ğg]umun)${_TR}*|` +
      `s[ıiİ1!*]+[çc](?:ar[ıiİ]m|ay[ıiİ]m|t[ıiİ][ğg][ıiİ]m)${_TR}*|` +
      `koy?du(?:[ğg]?u)?mun${_TR}*|` +
      `koy?du[ğg]um${_TR}*|` +
      `[çc]akt[ıiİ][ğg][ıiİ]m[ıiİ]n${_TR}*)` + _TR_OFFSPRING,
    `[a4â]+${_S}m+${_S}(?:ın(?:a|dan|ı|da|ıza|ızdan|ızı|ızda)|ı${_S}n${_S}(?:a|dan|nı|da))(?:\\s*(?:k[o0][yd]|s[o0]k|[çc]ak)${_TR}*${_TR_OFFSPRING})?`,
    `[a4â]+m+(?:[iİ]na|[iİ]ndan|[iİ]n[iİ]|[iİ]nda)(?:(?<=(?:anan[ıiİ]n|sen[iİ]n|onun|bunun|ebes[iİ]n[iİ]n|bac[ıiİ]n[ıiİ]n)\\s+[a4â]+m+(?:[iİ]na|[iİ]ndan|[iİ]n[iİ]|[iİ]nda))|\\s*(?:k[o0][yd]|s[o0]k|[çc]ak|g[iİ]t)${_TR}*${_TR_OFFSPRING})`,
    `[a4]+m+(?:[ıiİ]n[aı]?)?k[o0](?:y|du)${_TR}*`,
    `[a4]+${_S}m+${_S}[cç]+${_SN}(?:[ıiİ1!*u]+|[._*-])${_SN}[kğg]+${_TR}*`,
    `[a4]+${_S}m+${_S}(?:k+|q+)(?:'${_TR}{1,4})?`,
    `[a4]${_SEP}m${_SEP}(?:k|q)(?:'${_TR}{1,4})?`,
    `[a4]+${_S}q+(?<!\\(aq(?=\\.?\\)))(?:'${_TR}{1,4})?`,
    `[o0]+${_S}r+${_S}[o0u]+${_S}[s$]+${_S}[bp]+${_S}[uüv]+${_TR}*(?:\\s+(?:[cç][o0][cç][uü][ğgklr]${_TR}*|evla[dt]${_TR}*|d[öo]l${_TR}*|k[uü]r[uü](?:s[uü]|lar[ıiİ])${_TR}*))?`,
    `[o0]${_HS}r${_HS}[o0u]${_HS}[s$]${_HS}[bp]${_HS}[uüv]${_TR}*`,
    `o${_S}ç+(?:lar${_TR}*|ler${_TR}*|un|ün|ocu[ğgk]${_TR}*|\\s+kurusu)?`,
    `o${_SEP}ç`,
    `o(?:clar${_TR}*|cler[iİ]${_TR}*|cocu[ğgk]${_TR}*)`,
    `p+${_SN}[iıİ1!*]+${_SN}ç+(?!uta)${_TR}*(?:\\s+(?:kuru(?:su|lar[ıiİ])|evla[dt]${_TR}*|[cç][o0][cç][uü][ğgklr]${_TR}*))?`,
    `p${_SEP}[iıİ1!]${_SEP}ç`,
    `p+[iıİ1!*]+c(?:[iİ]n|ler${_TR}*|l[iİ]k${_TR}*|t[iİ]r${_TR}*|\\s+(?:kuru(?:su|lar[ıiİ])|evla[dt]${_TR}*|cocu[ğgk]${_TR}*))`,
    `p[iİ]c(?<=(?:sen[iİ]|ulan|amk|aq|orospu|[sş]erefs[iİ]z|o|bu|lan)\\s+p[iİ]c)`,
    `b+${_S}(?:[o0]{3,}|[o0])${_S}k+(?:(?:a|un|unu|una|unda|undan|ta|tan|lu|luk|lar${_TR}*|tanl[ıiİ]k|lama${_TR}*|lad[ıiİ]${_TR}*|lay${_TR}*|çu${_TR}*|um|umuz|unuz|tur|mu[sş]|sun|umsu|p[üu]s[üu]r)|u(?!\\s+(?:no|wa|ga|wo|o|dake|tachi|ra)(?![${_LONLY}]))|(?!\\s+choy(?![${_LONLY}])))`,
    `d+${_S}[ö0]+${_S}l(?!len|leme|le[yd]|üt|yata[ğg])(?:ü|ün|ünü|ünden|üne|ler[iıİ]?n?[eiİ]?|e|üm|ümüz|süz|ümsü)?(?:\\s+[iİ]sraf[ıiİ]${_TR}*)?`,
    `dol\\s+[iİ]sraf[ıiİ]${_TR}*`
  ].join('|') + `)${_RB}`,

  // 2. TR_CORE_2
  `${_LB}(?:` + [
    `(?:(?:ha)?s+${_SN}[iİ1!*]*${_SN}k+${_S}t+${_SN}[iİ1!*]+${_SN}r+${_TR}*(?:\\s+g[iİ]t${_TR}*)?|` +
      `s${_SEP}[iİ1!]${_SEP}k${_SEP}t${_SEP}[iİ1!]${_SEP}r(?:${_SEP}g(?:${_SEP})?[iİ](?:${_SEP})?t)?${_TR}*|` +
      `s${_HS}k${_HS}m|` +
      `s+${_SN}[iİ1!*]+${_SN}t${_S}t+${_SN}[iİ1!*]+${_SN}r+${_TR}*(?:\\s+g[iİ]t${_TR}*)?|` +
      `s+${_SN}[iİ1!*]+${_SN}k(?!ke|let|lon|kim|[iİ]nt|[ıiİ]c[ıiİ])k*(?:(?:er|ec|ey|t|[iİ][kmpnly]|m[ieİ]|s[ieİ]|[iİ][şs]|t[iİ]r|t[iİ][ğg]|tü|ten|ko|kafal[ıiİ]|k[ıiİ]r[ıiİ][ğg][ıiİ]|bey[iİ]nl[iİ])${_TR}*|[iİ](?![a-zçğıöşüİ])|\\s+(?:kafal[ıiİ]|k[ıiİ]r[ıiİ][ğg][ıiİ]|bey[iİ]nl[iİ])${_TR}*)?|` +
      `s+${_S}k+(?:er(?:[iİ]m|s[iİ]n|[iİ]z|ler)|erm|ecem|cem|ey[iİ]m|y[iİ]m|[iİ]{2}m|[iİ]k|[iİ]me|mek|s[iİ]n|sn|sz|t[iİ][ğg]?[iİ]m|tr+)${_TR}*|` +
      `z+${_SN}[iıİ1!*]+${_SN}k+(?:er|ey|[iİ]m|t[iİ]|[iİ]k|[iİ][şs]|t[iİ]r)${_TR}*)` + _TR_OFFSPRING,
    `g+${_S}ö+${_S}t(?!ür|ur|ünç|unc|ebek|eborg|ze|ter|tin|tlich|tingen)(?:(?:ün|üm|ü|e|te|ten|ler|lü|süz|çü|oş|osh|lek|elek|veren|k[ıiİ]l[ıiİ]|del[iİ][ğg]|o[ğg]lan|lale)${_TR}*|\\s+(?:veren|lale${_TR}*|del[iİ][ğg]${_TR}*|o[ğg]lan${_TR}*|k[ıiİ]l[ıiİ]|k[o0][yd]${_TR}*|s[o0]k${_TR}*))?`,
    `g+${_SN}[0*]+${_SN}t+${_TR}*`,
    `g+o+t(?:(?:veren|lek|elek|osh|o[sş]|lale${_TR}*|del[iİ][ğg]${_TR}*|o[ğg]lan${_TR}*|[üu]ne|[üu]n[üu]|[üu]nden|[üu]ndek[iİ]|ten(?=\\s+(?:ver|ye|y[iİ]|s[iİ]k|g[iİ]r|[çc][ıiİ]k|s[o0]k))|ler|ler[iİ]|[üu]m|[üu]n|k[ıiİ]l[ıiİ])(?:\\s+(?:k[o0][yd]|s[o0]k)${_TR}*)?|\\s+(?:veren|lale${_TR}*|del[iİ][ğg]${_TR}*|o[ğg]lan${_TR}*|k[ıiİ]l[ıiİ]))`,
    `g+t+(?:veren|lek|elek|nde|nden|ne|ten)${_TR}*`,
    `(?:dal\\s*)?y+${_S}[a@4]+${_S}r(?:${_S}r+${_S}[a@4]*${_S}[kğgm]+|${_S}[a@4]+${_S}[kğg]+)${_TR}*`,
    `(?:dal\\s*)?[td]+${_S}[a@4]+${_S}[sş$]{1,4}(?:[._*-][sş$]{1,3})?${_S}[a@4]+${_S}[kğg]+${_TR}*`,
    `(?:p+${_S}[e3]+${_S}z+${_S}[e3]+${_S}v+${_S}[e3]+${_S}n+${_S}[gk]+|` +
      `[gk]+${_S}[a@4]+${_S}v+${_S}[a@4]+${_S}[dt]+|` +
      `k+${_S}[a@4]+${_S}n+${_S}c+${_SN}[ıiİ1!*]+${_SN}[kğg]+|` +
      `k+${_S}[a@4]+${_S}h+${_S}p+${_S}[e3]+|` +
      `k+${_S}[a@4]+${_S}l+${_S}t+${_S}[a@4]+${_S}[kğg]+|` +
      `k+${_S}[e3]+${_S}v+${_S}[a@4]+${_S}[sş$]+${_S}[e3]+|` +
      `f+${_S}[a@4]+${_S}h+${_SN}[iıİ1!*]+${_SN}[sş$]+${_S}[e3]+|` +
      `s+[üu]rt[üu]k|` +
      `y+${_S}[a@4]+${_S}v+${_S}[sş$]+${_S}[a@4]+${_S}[kğg]+)${_TR}*` + _TR_OFFSPRING,
    `k+${_S}[a@4]+${_S}[ş$]+${_S}[a@4]+${_S}r+(?<!(?:esk[iİ]|taze|rende(?:lenm[iİ][sş])?|d[iİ]l[iİ]m|d[iİ]l[iİ]ml[iİ]|köy|kars|trakya|tost|sucuklu|er[iİ]m[iİ][sş]|er[iİ]tme|ya[ğg]l[ıiİ]|gr|gram|kg|k[iİ]lo)\\s+kaşar)(?!l[ıiİ](?![kğg])|\\s+(?:peyn[iİ]r|tost|p[iİ]de|börek|po[ğg]a[çc]a|sucuk|ekmek|sandv[iİ][çc]|p[iİ]zza|omlet|menemen|sos|er[iİ]me|d[iİ]l[iİ]m|gr(?![${_LONLY}])|gram|kg(?![${_LONLY}])|k[iİ]lo))${_TR}*`,
    `(?:[iıİ1!*]{1,6}${_SN}[bp]+${_S}n+${_S}[e3]+|p+${_S}[uü]+${_S}ş+${_S}t+|p+u+s+t+(?:lar|luk|un|sun)|p+u+s+t+(?![\\p{L}\\p{M}])|godoş+|totoş+|o[ğg]lanc[ıiİ]|l[iİ]boş+|s+[a@4]+k+s+[o0]+c+u+)${_TR}*`,
    `s+[a@4]+k+s+[o0]+(?:y[au]|yu|da|dan|lar${_TR}*)?`,
    `otuzb[iİ]r(?![iİ]nc[iİ])${_TR}*`,
    `s[ıiİ1!*]+[çc](?:(?:t[ıiİuü]|acak|m[ıiİ][sş]|ıyor|ar[ıiİ]?|ay[ıiİ]m|ma[kys]?)${_TR}*)?`,
    `(?:g${_S}[e3]${_S}r${_S}[iıİ1!]${_S}\\s*z${_S}[e3]${_S}k${_S}[aâ@4]${_S}l${_S}[ıiİ]|[a4]+${_S}p+${_S}t+${_S}[a@4]+${_S}l+|s+${_S}[a@4]+${_S}l+${_S}[a@4]+${_S}k+|ahmak|dangalak|mankafa|at\\s?kafas[ıiİ]|bey[iİ]ns[iİ]z|embes[iİ]l|[sş]erefs[iİ]z|c[iİ]b[iİ]ll?[iıİ]yets[iİ]z|veled[\\s._-]*[iİ]?[\\s._-]*z[iİ]na|[iİ]to[ğg]lu\\s+[iİ]t|hays[iİ]yets[iİ]z|namussuz)${_TR}*`
  ].join('|') + `)${_RB}`,

  // 3. DE_ALL
  `${_LB}(?:` + [
    `[a4ä]+${_S}r+${_S}s+${_S}c+${_S}h+(?:e|es|en|frei(?:e|en|er|es|em)?|[._-]?(?:l[o0]ch${_DE}*|l[öo0]e?cher${_DE}*|geige[n]?|gesicht(?:er|ern|s)?|kriecher[n]?|fick${_DE}*|treten${_DE}*|karte|krampe[n]?))?`,
    `(?:ober|voll|super|mega|riesen|haupt)[a4ä]+${_S}r+${_S}s+${_S}c+${_S}h+(?:l[o0]ch${_DE}*|l[öo0]e?cher${_DE}*)`,
    `a[ \\t/_-]+r[ \\t/_-]+s[ \\t/_-]+c[ \\t/_-]+h[ \\t/_-]+l[ \\t/_-]+o[ \\t/_-]+c[ \\t/_-]+h`,
    `ver[a@4]+rsch${_DE}*`,
    `(?:mutter|kopf|ab|ver)?f+${_SN}[i1!*]+${_SN}c+${_S}k+(?!le(?:ness|r|st)?(?![${_LONLY}]))${_DE}*`,
    `(?:kopf|ab)?gef+[i1!*]+ckt${_DE}*`,
    `abgef+u+c+k+t+${_DE}*`,
    `s+${_S}c+${_S}h+${_S}[e3]+${_S}[i1!]+${_S}(?:[ßβ]+|[s$]{2,})${_DE}*`,
    `(?:be|ge|an|ver)sch[i1!]+(?:[ßβ]+|[s$]{2,})${_DE}*`,
    `huren(?:sohn${_DE}*|s[öo]e?hn${_DE}*|tochter|t[öo]chter[n]?|bock|kind${_DE}*)?|hundes(?:ohn${_DE}*|[öo]hn${_DE}*)`,
    `hure|nutten?`,
    `f+${_S}[o0]+${_S}t+${_S}z+${_S}[e3]+n?`,
    `schlamp(?:en?|ig${_DE}*)`,
    `mist(?:st[üu]ck|kerl|vieh)${_DE}*`,
    `drecks(?:s?au|s?äue|s?ack|s?äcke|kerle?|köter|pinto|loch|laden|pack|schweine?|fotzen?|huren?|s?t[üu]ck${_DE}*)`,
    `schweinehund${_DE}*|sauhund${_DE}*|sackgesicht${_DE}*|hackfresse[n]?|schwanzlutscher${_DE}*|schlappschwanz${_DE}*|schwanz(?:es)?|pimmel[ns]?`,
    `(?:ab|fertig|flach|rum|voll|ein|ge|ver)?w+${_SN}[i1!*]+${_SN}c+${_S}h+${_S}s+${_DE}*`,
    `(?:ver|an|be)p+${_SN}[i1!*]+${_SN}s${_S}s+(?:en|t|te|ten)?|p+${_SN}[i1!*]+${_SN}s${_S}s+(?:ern?|en|t|nelken?)`,
    `vollidiot${_DE}*`,
    `dummk[oö]pf${_DE}*`,
    `(?:ver|be|ge)?k+${_S}[a@4]+${_S}c+${_S}k+(?:e|en|t|te|er|bratzen?|haufen|stift|wurst|schei(?:[ßβ]+|[s$]{2,})e?)?|hirnkacke[n]?|kackcity`,
    `spast(?:i|is|en|ikern?)?`,
    `missgeburt(?:en)?`,
    `kanak(?:e|en)|schwuchtel${_DE}*`
  ].join('|') + `)${_RB}`,

  // 4. EN_CORE_1
  `${_LB}(?:` + [
    `(?:m[o0]th[e3]r|cluster|mind|bum|dumb|rat|tit|face|skull|finger)[._-]?f+[u*v@0]+c?k+[a-z]*|butt[ \\t._-]?f+[u*v@0]+c?k+[a-z]*`,
    `(?:f+|ph+)${_SN}[u*v@0y]+${_SN}[cx]+k+(?:in'(?![${_LONLY}])|[a-z]+|[ \\t]+(?:face|head|boy|wit)s?)?`,
    `f+${_S}c+${_S}k+(?:s|ed|er|ers|ing|in'(?![${_LONLY}])|in|t|n|off|head[s]?|face[s]?|tard[s]?)?`,
    `f+${_SN}[u*v@0]+${_SN}k+(?:s|ed|er|ers|ing|in'(?![${_LONLY}])|in|t|n|off|head[s]?|face[s]?|tard[s]?)?`,
    `f+[u*v@0]+c{2}b[o0][i1]s?`,
    `f[*#]{1,3}k(?:s|ed|er|ers|ing|in)?`,
    `f${_SEP}u${_SEP}c${_SEP}k(?:${_SEP}i${_SEP}n${_SEP}g|${_SEP}e${_SEP}[dr]|${_SEP}(?:ing|er|ed|s)|ing|er|ed|s)?`,
    `m[o0]f[o0]s?|s[._-]?t[._-]?f[._-]?u|g[._-]?t[._-]?f[._-]?o|l[._-]?m[._-]?f[._-]?a[._-]?o|omfg`,
    `m[ \\t]+o[ \\t]+t[ \\t]+h[ \\t]+e[ \\t]+r[ \\t]+f[ \\t]+u[ \\t]+c[ \\t]+k(?:[ \\t]+e[ \\t]+r)?`,
    `(?:bull|horse|dip|bat|ape|slap|dog|chicken|jack|cat|gob)[._-]?s+h+[i1!*]+t+(?:s|ty|tier|tiest|ting|ted|ter|ters|es?|head[s]?|hole[s]?|show[s]?|storm[s]?|post[a-z]*)?`,
    `s+${_SN}(?:h+${_SN}[i1!*]+|\\*${_SN}[i1!]+)${_SN}t+(?:s|ty|tier|tiest|ting|ted|ter|ters|es?|head[s]?|hole[s]?|face[s]?|bag[s]?|show[s]?|storm[s]?|post[a-z]*|stain[s]?|load[s]?|ton[s]?|less|box(?:es)?|bird[s]?|brick[s]?|talk[a-z]*|list[s]?|house[s]?|faced|can[s]?|kick[a-z]*|heel[s]?|stick[s]?|sburgh)?`,
    `s+h+y+t+(?:s|t|ty|head[s]?|hole[s]?|show[s]?|box(?:es)?)?`,
    `s${_SEP}h${_SEP}i${_SEP}t(?:${_SEP}t${_SEP}y|${_SEP}(?:ty|ting|head)|ty|ting|head)?`,
    `b${_SEP}u${_SEP}l${_SEP}l${_SEP}s${_SEP}h${_SEP}i${_SEP}t`,
    `[a4@]+${_SN}[s$*]${_SN}[s$*]+${_SN}(?:h+${_SN}[o0*]+${_S}l+${_S}[e3]+s?|hats?|wipes?|clowns?|faces?|lickers?|kissers?|bags?|munch(?:es|ers?)?|heads?|wads?|pirates?|bandits?)`,
    `[a4]+${_SN}[s$*]${_SN}[s$*]+(?:es)?(?<!(?:herz|pik|karo|kreuz|ein|das|sein|ihr)[\\s-]+ass)(?<!(?<!\\.)\\.ass)(?!\\s+im\\s+ärmel)`,
    `(?:butt|bum)[._-]?h[o0*]les?|a-?h[o0*]le[s]?`,
    `(?:dumb|fat|jack|smart|bad|lazy|tight|dead|head|bitch|punk|ugly|candy|cheap|hard)[._-]?[a4]+[s$*]{2,}(?:es)?`,
    `[a4]+${_S}r+${_S}s+${_S}e+(?:s|[._-]?(?:h[o0]les?|hats?|wipes?|lickers?))?`,
    `a${_SEP}s${_SEP}s${_SEP}h${_SEP}o${_SEP}l${_SEP}e(?:${_SEP}s|s)?`,
    `(?:sons?\\s+of\\s+(?:a\\s+(?:(?:f[u*v@0y#]*c?k(?:ing|in'?)|goddamn|damn)\\s+)?)?|sonuva[._-]?|sum[._-]?)?b+${_SN}[i1!*]+${_SN}(?:t|[ao]t?)${_S}c+${_S}h+(?:es|ed|ing|y|ier|iest|ez|ass(?:es)?|slaps?|made)?`,
    `b${_SEP}i${_SEP}t${_SEP}c${_SEP}h(?:es|ing|y)?`,
    `c+[o0*]+c+k+[._-]?(?:suck|head|bite|gobbl|wombl|block)[a-z]*`,
    `c+[._-]?[o0*]+c+[._-]?k+ed(?=\\s+up\\b)`,
    `c+${_SN}[o0*]+${_SN}c+${_S}k+s?(?!(?:tail|pit|roach|ade|atiel|atoo|atrice|alorum|fighter|le|crow|-a-doodle))`,
    `c+${_SN}[u*v0]+${_SN}n+${_S}t+(?:s|y|ish|faces?|lick[a-z]*|bags?|flaps?|hairs?)?`,
    `c${_SEP}u${_SEP}n${_SEP}t(?:s|y)?`
  ].join('|') + `)${_RB}`,

  // 5. EN_CORE_2
  `${_LB}(?:` + [
    `d+${_SN}[i1!*]+${_SN}c+${_S}k+(?<!moby[-\\s]dick)(?<!(?:durch|ziemlich|etwas|recht|ganz|richtig|sehr|zu|überhaupt|echt|schön|arg|viel\\s+zu|nicht\\s+so)\\s+dick)(?!\\s+(?:und\\s+(?:dünn|rund|fett)|aufgetragen|auftragen|eingepackt|belegt|bestrichen|verpackt|genug|ist(?![${_LONLY}])|war(?![${_LONLY}])|sein(?![${_LONLY}])|werden(?![${_LONLY}])|gemacht))(?:s|ed|ing|heads?|wads?|[ \\t]*less|bags?|faces?|weeds?|cheese|rid[a-z]*|suck[a-z]*)?`,
    `p+r+[i1!*]+c+k+s?(?!ly|le)`,
    `bellends?|w[a@4]+nk(?:ers?|ing|ed|s|stains?)?|b[o0]ll[o0]cks|bugger(?:s|ed|ing)?|tossers?|kn[o0]b(?:heads?|ends?)`,
    `p+${_SN}(?:[u*v@0]+${_SN}[s$]${_SN}[s$]+|[uv@0]+${_SN}[s$*]${_SN}[s$*]+)${_SN}(?:y|ies|[e3i1]+)(?:s|es|ing|lips|lick[a-z]*|whip[a-z]*)?(?!cat|willow)`,
    `(?:cum[._-]?)?s+${_S}l+${_SN}[u*v0]+${_SN}t+(?:s|ty|tier|tiest|bags?)?`,
    `w+${_S}h+${_SN}[o0*]+${_SN}r+(?:[e3]+(?:s|d|houses?|bags?)?|ing)`,
    `sk[a@4]+nk(?:s|y)?|cum(?:shot[s]?|ming|bag[s]?|dump(?:sters?)?)|(?<!\\b(?:summa|magna|bene)\\s+)cum(?![-\\s]+(?:laude|grano|dividend|rights?|warrants?|coupons?|bonus(?:es)?|interest|distributions?|tempore|hoc|all|div|cap)\\b)|blowjob[s]?|dildo(?:e?s)?|boner[s]?|testicle[s]?`,
    `jizz(?:bag[s]?|ed|ing|m)?|(?:jack|jerk)(?:off[s]?|ing\\s+off)|scumbag[s]?`,
    `t+${_SN}[i1!*]+${_SN}t(?:[s$*]+|t+(?:[i1!]+[e3]+[s$*]+|y+))`,
    `b+[o0]{2,}b+(?:s|ies?|y(?<!blue-footed\\s+booby)(?!\\s*-?\\s*trap))?`,
    `t+${_S}w+${_SN}[a@4*]+${_SN}t+(?:s|waffles?|faces?)?`,
    `n+${_SN}[i1!*]+${_SN}g${_S}g+${_S}[e3@a4]+[rz]*s?`,
    `f+[a@4]+gg+[o0]+t+s?|f+[a@4]+g+(?:s|gy)?`,
    `b+${_SN}[a@4*]+${_SN}s+${_S}t+${_SN}[a@4*]+${_SN}r+${_S}d+s?`,
    `d[o0]uche(?:y|s|bags?|canoes?|nozzles?)?`,
    `(?:re|lib)t[a@4]+rd(?:s|ed)?`,
    `(?:g[o0]d[._-]?)?d+${_SN}[a@4*]+${_SN}m+(?:n+(?:s|ed|it|ing)?|m+it+)`,
    `p+${_SN}[i1!*]+${_SN}s${_S}s+(?:es|ed|ing|ers?|off|heads?|flaps?)?`,
    `w[._-]?t[._-]?f`,
    `(?:[fsbcda]\\*{3,}[a-z]*|f\\*{2}k[a-z]*|s\\*{2}t[a-z]*|sh\\*{2}[a-z]*|b\\*{2,3}(?:ch|h)[a-z]*|c\\*{2}[tk][a-z]*|d\\*{2}[kn][a-z]*|a\\*{1,2}shole[s]?|a\\*{2}hole[s]?|p\\*{2,3}y|m[*#]{3,6}f[*#]{3,7}[a-z]*)`
  ].join('|') + `)${_RB}`,

  // 6. SUBTITLE_BRACKETS
  `\\[\\s*_+\\s*\\](?![${_LONLY}])`
];

const COMPILED_RULES = PROFANITY_PATTERNS.map(p => new RegExp(p, 'giu'));
const RULE_LANG_TAGS = ['tr', 'tr', 'de', 'en', 'en', 'all'];

let _cachedCustomBlockedKey = '';
let _cachedCustomBlockedRe = null;
let _cachedCustomSubMap = null;
let _cachedCustomAllowedKey = '';
let _cachedCustomAllowedSet = null;

function escapeRegexLiteral(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getCustomBlockedData(words) {
  if (!Array.isArray(words) || words.length === 0) return { re: null, subMap: null };
  const key = words.join('\u0001');
  if (key === _cachedCustomBlockedKey) return { re: _cachedCustomBlockedRe, subMap: _cachedCustomSubMap };

  const cleaned = [];
  const subMap = new Map();
  for (let i = 0; i < words.length; i++) {
    if (typeof words[i] !== 'string') continue;
    const rawEntry = words[i].replace(/[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF]/g, '').normalize('NFC').trim();
    const eqIdx = rawEntry.indexOf('=');
    const rawWord = (eqIdx > 0 ? rawEntry.slice(0, eqIdx) : rawEntry)
      .replace(/\u0130/g, 'i')
      .replace(/\p{M}/gu, '')
      .trim()
      .replace(/\s+/g, ' ');
    const rawSub = eqIdx > 0 ? rawEntry.slice(eqIdx + 1).trim().replace(/\s+/g, ' ') : '';
    if (rawWord.length >= 2 && rawWord.length <= 48 && /[\p{L}\p{N}]/u.test(rawWord)) {
      cleaned.push(rawWord);
      if (rawSub.length >= 1 && rawSub.length <= 48) {
        subMap.set(rawWord.toLowerCase(), rawSub);
      }
    }
  }
  if (cleaned.length === 0) {
    _cachedCustomBlockedKey = key;
    _cachedCustomBlockedRe = null;
    _cachedCustomSubMap = null;
    return { re: null, subMap: null };
  }
  cleaned.sort((a, b) => b.length - a.length);
  const alts = cleaned.map(w => escapeRegexLiteral(w).replace(/ /g, '\\s+'));
  _cachedCustomBlockedKey = key;
  _cachedCustomBlockedRe = new RegExp(`${_LB}(?:${alts.join('|')})${_RB}`, 'giu');
  _cachedCustomSubMap = subMap.size > 0 ? subMap : null;
  return { re: _cachedCustomBlockedRe, subMap: _cachedCustomSubMap };
}

function getCustomAllowedSet(words) {
  if (!Array.isArray(words) || words.length === 0) return null;
  const key = words.join('\u0001');
  if (key === _cachedCustomAllowedKey) return _cachedCustomAllowedSet;

  const set = new Set();
  for (let i = 0; i < words.length; i++) {
    if (typeof words[i] !== 'string') continue;
    const norm = normalizeAllowlistKey(words[i]);
    if (norm.length >= 2) set.add(norm);
  }
  _cachedCustomAllowedKey = key;
  _cachedCustomAllowedSet = set.size > 0 ? set : null;
  return _cachedCustomAllowedSet;
}

// Sentence context guards
const _DE_CONTEXT_HINT = /(?<![\p{L}])(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|ist|sind|war|waren|wird|werden|nicht|sehr|und|oder|aber|auch|mit|für|auf|über|unter|mein|meine|dein|sein|ihr|kater|hund|buch|bauch|jacke|schicht|wand|haut|scheibe|brot|suppe|soße|wolke|nebel|luft|schnee|karte|spiel|blatt|trumpf|stich|gezogen|schneide|bleibt|macht|ganz|etwas|recht|noch|schon|dünn|fett|rund|breit|groß|schwer|leicht|hart|weich|kalt|warm|schlecht|durch|gegen|ohne|zwischen|vom|zum|zur|herz|pik|karo|kreuz|ärmel)(?![\p{L}])/iu;
const _DE_ASS_HINT = /(?<![\p{L}])(?:tablette[n]?|kapsel[n]?|mg(?![\p{L}])|apotheke[n]?|wirkstoff[e]?|dosierung|acetylsalicylsäure|aspirin|schmerzmittel)(?![\p{L}])/iu;
const _EN_PROFANITY_HINT = /\b(?:suck|my|your|his|her|big|small|tiny|such\s+a|what\s+a|you|be\s+a|like\s+a|dumb|kiss|stupid|lazy|fat|kick|fuck|shit|bitch|cunt|hole|hat|wipe|clown|face|lick|bag)\b/i;
const _TR_KASAR_CONTEXT = /(?<![\p{L}])(?:rende(?:le[a-zçğıöşü]*)?|dilim(?:li)?|tost[a-zçğıöşü]*|peynir[a-zçğıöşü]*|kilo[a-zçğıöşü]*|gram[a-zçğıöşü]*|gr(?![\p{L}])|kg(?![\p{L}])|bim(?:'?[a-zçğıöşü]*)?|market[a-zçğıöşü]*|kahvalt[ıi][a-zçğıöşü]*|börek[a-zçğıöşü]*|pide[a-zçğıöşü]*|pizza[a-zçğıöşü]*|sucuk[a-zçğıöşü]*|eri(?:di|yor|r|mez|t[a-zçğıöşü]*)?|erimi[sş]|yağl[ıi]|eski|taze|poğaça|omlet|menemen|sandvi[cç]|ekmek|kars|trakya|köy|pastırma|yumurta|zeytin|migros|a101|fırın[a-zçğıöşü]*|[ıi]zgara[a-zçğıöşü]*|künefe[a-zçğıöşü]*|makarna[a-zçğıöşü]*|mantar[a-zçğıöşü]*)(?![\p{L}])/iu;
const _EN_FAG_SMOKE_HINT = /\b(?:smok(?:e[sd]?|ing)|light(?:ing|ed)?|bum(?:m(?:ed|ing))?|roll(?:ed|ing)?|puff(?:ed|ing)?|pack(?:et)?\s+of|have|having|grab|need|want)\s+(?:a\s+)?fags?\b|\bfags?\s+(?:break|end|butt|ash|packet|pack|smoke|paper)\b/i;
const _TR_PUST_INSULT_HINT = /(?<![\p{L}])(?:seni|gidi|herif|adam|lan|ulan|oğlum|tam\s+bir|ne\s+biçim)(?![\p{L}])/iu;
const _EN_PUST_MEDICAL_HINT = /\b(?:skin|rash|acne|lesion|wound|medical|doctor|symptom|dermatolog|pus|infect|blister|bump|the|a|an|is|was|are|with|from|of)\b/i;
const _DE_SCHWANZ_ANIMAL_HINT = /(?<![\p{L}])(?:hund(?:es?)?|katze[n]?|kater[s]?|pferd(?:es?)?|fuchs(?:es)?|vogel[s]?|vögel[n]?|affe[n]?|maus|mäuse[n]?|ratte[n]?|schlange(?:n|\s+stehen)?|löwe[n]?|tiger[s]?|wolf(?:es)?|bär(?:en)?|kuh|schwein(?:e[ns]?)?|fisch(?:e[ns]?)?|krokodil[s]?|drache[n]?|eichhörnchen|komet(?:en)?|pfau(?:en)?|tier(?:e[ns]?)?|wedel(?:n|t|te|ten)?|eingezogen|einziehen|am\s+ende)(?![\p{L}])/iu;
const _DE_SCHWANZ_VULGAR_HINT = /(?<![\p{L}])(?:meinen|meinem|deinen|deinem|seinen|seinem|ihren|ihrem|euren|eurem|unseren|unserem|einen|keinen|du|fotze|arsch(?:loch)?|fick[a-zäöüß]*|lutsch[a-zäöüß]*|blas[a-zäöüß]*|pimmel|sack|eier|hose|unterhose|einpack[a-zäöüß]*|pack[a-zäöüß]*|zeigt|anfass[a-zäöüß]*|fasst|abfällt|steif[a-zäöüß]*|hart[a-zäöüß]*)(?![\p{L}])/iu;
const _HAS_LETTER_OR_BRACKET = /[\p{L}\[]/u;

// Normalization, zero-width, NBSP, fullwidth/math/ligature & mixed-script confusable offset mapping
const _NEEDS_NORM_RE = /[\p{M}\u00A0\u0130\u00AD\u034F\u061C\u180E\u2007\u200B-\u200F\u202A-\u202F\u2060-\u2069\uFE00-\uFE0F\uFEFF\uFB00-\uFB04\uFF10-\uFF5A\u0370-\u03FF\u0400-\u04FF\u{1D400}-\u{1D7FF}]/u;
const _ZW_SINGLE_RE = /^[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF]/;
const _COMBINING_MARK_RE = /^\p{M}/u;
const _VALID_NFC_LATIN_RE = /^[a-zA-ZçğıöşüäâîûéÇĞİÖŞÜÄÂÎÛÉ]$/;
// Greek β intentionally omitted; handled via [ßβ] in DE_ALL, never β -> b
const _CONFUSABLE_MAP = Object.fromEntries(
  'аa еe ёe іi їi јj оo рp сc уy хx кk тt вb нh ѕs үy АA ВB ЕE КK МM НH ОO РP СC ТT ХX ІI ЅS ҮY ΑA ΒB ΕE ΖZ ΗH ΙI ΚK ΜM ΝN ΟO ΡP ΤT ΥY ΧX αa εe ηn ιi κk μu νv οo ρp σs ςs τt υu χx ωw'
    .split(' ').map(p => [p[0], p[1]])
);
const _CONFUSABLE_ANY_RE = /[\u0370-\u03FF\u0400-\u04FF]/;
const _MIXED_LATIN_OR_OBF_RE = /[a-zA-ZçğıöşüäâîûéÇĞİÖŞÜÄÂÎÛÉ@$*]/;
const _CONFUSABLE_TOKEN_RE = /[^\s,;!?()\[\]{}"'“”„«»—]+/g;

// Protected span patterns (URLs, localhost/IPv4, Windows/POSIX paths, @handles, emails, snake_case, file extensions)
const _PROTECTED_TRIGGER_RE = /[@/.\\_?#]/;
const _PROTECTED_PATTERNS = [
  /https?:\/\/(?:\[[0-9a-fA-F:.]+\](?::\d{1,5})?[^\s<>"')\]}]*|[^\s<>"')\]}]+)/gi,
  /(?<![\p{L}\p{N}._-])www\.[^\s<>"')\]}]+/giu,
  /(?<![\p{L}\p{N}@_.-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|io|dev|edu|gov|co|uk|de|tr|app|gg|me|tv|ai|xyz|info|biz|ru|fr|nl|jp|cn|br|in|ca|au)(?::\d{1,5})?[\/?#][^\s<>"')\]}]+/giu,
  /(?<![\p{L}\p{N}_-])(?:localhost|(?:\d{1,3}\.){3}\d{1,3})(?::\d{1,5})?[\/?#][^\s<>"')\]}]*/giu,
  /(?:(?<![\p{L}\p{N}_-])[a-z]:\\|(?<![\p{L}\p{N}_\\-])\\\\[^\s\\/:*?"<>|]+\\)(?:[^\s\\/:*?"<>|]+\\)*[^\s\\/:*?"<>|]*/giu,
  /(?<![\p{L}\p{N}_-])(?:~)?\/[\p{L}\p{N}._-]+(?:\/[\p{L}\p{N}._-]+)+(?![\p{L}\p{N}_-])/gu,
  /(?<![\p{L}\p{N}_.+-])[\p{L}\p{N}_.+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])@[\p{L}\p{N}_.-]+(?:\/[\p{L}\p{N}_.-]+)?/gu,
  /(?<![\p{L}\p{N}_])[\p{L}\p{N}]+(?:_[\p{L}\p{N}]+)+(?![\p{L}\p{N}_])/gu,
  /(?<![\p{L}\p{N}_.-])[\p{L}\p{N}_.-]+\.(?:ass|sik\.js|js|ts|mjs|cjs|jsx|tsx|py|rb|go|rs|java|cpp|c|h|cs|php|html|css|scss|json|xml|yaml|yml|md|txt|csv|png|jpe?g|gif|svg|webp|pdf|mp4|mp3|wav|vtt|srt|zip|tar|gz)(?![\p{L}\p{N}_-]|\.[\p{L}\p{N}_-])/giu,
  /(?<![\p{L}\p{N}._\/-])[\p{L}\p{N}._-]+(?:\/[\p{L}\p{N}._-]+){2,}(?![\p{L}\p{N}\/])/gu
];

function normalizeAllowlistKey(word) {
  return word.trim().normalize('NFC').replace(/\u0130/g, 'i').replace(/\p{M}/gu, '').toLowerCase();
}

function isAllowlisted(word, customAllowSet = null) {
  if (!word) return false;
  const trimmed = word.trim();
  const lower = trimmed.toLowerCase();
  if (ALLOWLIST_SET.has(lower)) return true;
  if (customAllowSet && customAllowSet.has(lower)) return true;
  if (_NEEDS_NORM_RE.test(trimmed)) {
    const key = normalizeAllowlistKey(trimmed);
    if (ALLOWLIST_SET.has(key)) return true;
    if (customAllowSet && customAllowSet.has(key)) return true;
  }
  return false;
}

/** Normalizes combining marks, NBSP, fullwidth/math/ligatures, and mixed-script confusables with UTF-16 offsets. */
function normalizeWithOffsets(text) {
  if (!_NEEDS_NORM_RE.test(text)) return null;

  let normText = '';
  const starts = [];
  const ends = [];
  const len = text.length;
  let i = 0;

  while (i < len) {
    if (_ZW_SINGLE_RE.test(text[i])) {
      i++;
      continue;
    }

    const cp = text.codePointAt(i);
    const cpLen = cp > 0xFFFF ? 2 : 1;
    const clusterStart = i;
    let clusterRaw = text.slice(i, i + cpLen);
    i += cpLen;

    // Gather combining marks (even if separated by zero-width chars) belonging to this base char
    while (i < len) {
      if (_ZW_SINGLE_RE.test(text[i])) {
        // Peek past contiguous zero-width chars to see if a combining mark follows
        let k = i + 1;
        while (k < len && _ZW_SINGLE_RE.test(text[k])) k++;
        if (k < len) {
          const nextCp = text.codePointAt(k);
          const nextCh = text.slice(k, k + (nextCp > 0xFFFF ? 2 : 1));
          if (_COMBINING_MARK_RE.test(nextCh)) {
            clusterRaw += nextCh;
            i = k + nextCh.length;
            continue;
          }
        }
        break;
      }
      const nextCp = text.codePointAt(i);
      const nextCh = text.slice(i, i + (nextCp > 0xFFFF ? 2 : 1));
      if (_COMBINING_MARK_RE.test(nextCh)) {
        clusterRaw += nextCh;
        i += nextCh.length;
      } else {
        break;
      }
    }

    const clusterEnd = i;
    if (cp === 0x00A0 || cp === 0x2007 || cp === 0x202F) {
      normText += ' ';
      starts.push(clusterStart);
      ends.push(clusterEnd);
      continue;
    }
    const hadMark = _COMBINING_MARK_RE.test(clusterRaw.slice(cpLen)) || /\p{M}/u.test(clusterRaw);
    const isTargetNfkc = (cp >= 0xFB00 && cp <= 0xFB04) || (cp >= 0xFF10 && cp <= 0xFF5A) || (cp >= 0x1D400 && cp <= 0x1D7FF);
    let normCluster = isTargetNfkc ? clusterRaw.normalize('NFKC') : clusterRaw.normalize('NFC');
    if (hadMark && !_VALID_NFC_LATIN_RE.test(normCluster)) {
      const stripped = clusterRaw.replace(/\p{M}/gu, '');
      normCluster = isTargetNfkc ? stripped.normalize('NFKC') : stripped;
    }
    normCluster = normCluster.replace(/\u0130/g, 'i').replace(/\p{M}/gu, '');
    if (!normCluster) continue;

    for (let j = 0; j < normCluster.length; j++) {
      normText += normCluster[j];
      starts.push(clusterStart);
      ends.push(clusterEnd);
    }
  }

  // Fold Cyrillic/Greek visual confusables ONLY inside mixed-script tokens (preserving pure RU/UK/EL prose)
  if (_CONFUSABLE_ANY_RE.test(normText)) {
    _CONFUSABLE_TOKEN_RE.lastIndex = 0;
    let tm;
    let rebuilt = '';
    let lastIdx = 0;
    let changed = false;
    while ((tm = _CONFUSABLE_TOKEN_RE.exec(normText)) !== null) {
      const tok = tm[0];
      if (_CONFUSABLE_ANY_RE.test(tok) && _MIXED_LATIN_OR_OBF_RE.test(tok)) {
        rebuilt += normText.slice(lastIdx, tm.index);
        for (let t = 0; t < tok.length; t++) {
          const ch = tok[t];
          const mapped = _CONFUSABLE_MAP[ch];
          if (mapped !== undefined) {
            rebuilt += mapped;
            changed = true;
          } else {
            rebuilt += ch;
          }
        }
        lastIdx = tm.index + tok.length;
      }
    }
    if (changed) {
      normText = rebuilt + normText.slice(lastIdx);
    }
  }

  return { normText, starts, ends };
}

const _DOTTED_OBFUSCATION_RE = /^(?:\p{L}\.){2,}\p{L}$/u;
const _SLASH_OBFUSCATION_RE = /^(?:~\/|\/)?(?:\p{L}\/){2,}\p{L}$/u;
const _SNAKE_OBFUSCATION_RE = /^(?:(?:\p{L}_){2,}\p{L}|(?:\p{L}_){3,})/u;
const _SNAKE_PAIR_RE = /^\p{L}_\p{L}$/u;

function getProtectedSpans(normText) {
  if (!_PROTECTED_TRIGGER_RE.test(normText)) return null;
  const hasSlash = normText.includes('/');
  const spans = [];
  for (let i = 0; i < _PROTECTED_PATTERNS.length; i++) {
    if ((i === 5 || i === 10) && !hasSlash) continue;
    const re = _PROTECTED_PATTERNS[i];
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(normText)) !== null) {
      const mEnd = m.index + m[0].length;
      const skipPosixObf = ((i === 5 || i === 10) && _SLASH_OBFUSCATION_RE.test(m[0]));
      let skipSnakeObf = false;
      if (i === 8) {
        if (_SNAKE_OBFUSCATION_RE.test(m[0]) || /^(?:o_ç|a_q)/iu.test(m[0])) {
          skipSnakeObf = true;
        } else if (_SNAKE_PAIR_RE.test(m[0])) {
          const pre = normText.slice(Math.max(0, m.index - 2), m.index);
          const post = normText.slice(mEnd, Math.min(normText.length, mEnd + 2));
          if (/^\p{L}[._*/-]$/u.test(pre) || /^[._*/-]\p{L}$/u.test(post)) skipSnakeObf = true;
        }
      }
      const skipDotObf = (i === 9 && _DOTTED_OBFUSCATION_RE.test(m[0]));
      if (!skipPosixObf && !skipSnakeObf && !skipDotObf) {
        spans.push([m.index, mEnd]);
      }
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  }
  return spans.length > 0 ? spans : null;
}

function overlapsProtectedSpan(start, end, spans) {
  if (!spans) return false;
  for (let i = 0; i < spans.length; i++) {
    if (start < spans[i][1] && end > spans[i][0]) return true;
  }
  return false;
}

/**
 * Protects ambiguous words by local sentence/page context (e.g., German "dick" / "Ass", Turkish culinary "kaşar").
 */
function isCleanByContext(match, fullText, matchOffset, context) {
  const lower = match.toLowerCase();

  if (lower === 'dick') {
    const start = Math.max(0, matchOffset - 80);
    const end = Math.min(fullText.length, matchOffset + match.length + 80);
    const snippet = fullText.slice(start, end);
    if (_EN_PROFANITY_HINT.test(snippet)) return false;
    const isDePage = Boolean(context && context.pageLang && context.pageLang.startsWith('de'));
    if (_DE_CONTEXT_HINT.test(snippet)) return true;
    if (isDePage && !/\b(?:a|the|is|are|was|were|that|this)\b/i.test(snippet)) return true;
  }

  if (match === 'Ass' || match === 'ASS' || match === 'Asses') {
    const start = Math.max(0, matchOffset - 80);
    const end = Math.min(fullText.length, matchOffset + match.length + 80);
    const snippet = fullText.slice(start, end);
    if (_EN_PROFANITY_HINT.test(snippet)) return false;
    const isDePage = Boolean(context && context.pageLang && context.pageLang.startsWith('de'));
    if (_DE_CONTEXT_HINT.test(snippet) || _DE_ASS_HINT.test(snippet)) return true;
    if (isDePage && !/\b(?:a|an|the|my|your|his|her|is|are|was|were|that|this)\b/i.test(snippet)) return true;
  }

  if (lower === 'fag' || lower === 'fags') {
    const start = Math.max(0, matchOffset - 80);
    const end = Math.min(fullText.length, matchOffset + match.length + 80);
    const snippet = fullText.slice(start, end);
    if (_EN_FAG_SMOKE_HINT.test(snippet)) return true;
  }

  if (lower === 'pust') {
    const start = Math.max(0, matchOffset - 80);
    const end = Math.min(fullText.length, matchOffset + match.length + 80);
    const snippet = fullText.slice(start, end);
    const isDePage = Boolean(context && context.pageLang && context.pageLang.startsWith('de'));
    if (_DE_CONTEXT_HINT.test(snippet)) return true;
    if (isDePage && !_TR_PUST_INSULT_HINT.test(snippet)) return true;
    if (_EN_PUST_MEDICAL_HINT.test(snippet) && !/[çğıöşüİ]/i.test(snippet)) return true;
  }

  if (lower.startsWith('kaşar') && !lower.startsWith('kaşarlık')) {
    const start = Math.max(0, matchOffset - 80);
    const end = Math.min(fullText.length, matchOffset + match.length + 80);
    const snippet = fullText.slice(start, end);
    if (_TR_KASAR_CONTEXT.test(snippet)) return true;
  }

  if (lower === 'boka') {
    const isTrPage = Boolean(context && context.pageLang && context.pageLang.startsWith('tr'));
    if (!isTrPage) {
      const start = Math.max(0, matchOffset - 80);
      const end = Math.min(fullText.length, matchOffset + match.length + 80);
      const snippet = fullText.slice(start, end);
      if (!/[çğıöşüİ]/i.test(snippet) && !/(?<![\p{L}])(?:sard[ıi]|sara[nr]|yara|bat|git|bu|bir|ne|her|ama|ben|sen)(?![\p{L}])/iu.test(snippet)) {
        return true;
      }
    }
  }

  if (lower === 'schwanz' || lower === 'schwanzes') {
    const start = Math.max(0, matchOffset - 80);
    const end = Math.min(fullText.length, matchOffset + match.length + 80);
    const snippet = fullText.slice(start, end);
    if (_DE_SCHWANZ_ANIMAL_HINT.test(snippet)) return true;
    if (!_DE_SCHWANZ_VULGAR_HINT.test(snippet)) return true;
  }

  return false;
}

function censorMatchedString(str, filterMode = 'remove', preserveFirst = false, censorChar = '*') {
  if (isAllowlisted(str)) return str;
  if (filterMode === 'remove') return '';
  const chars = Array.from(str);
  if (chars.length <= 1) return censorChar;
  if (preserveFirst) {
    return chars[0] + censorChar.repeat(chars.length - 1);
  }
  return censorChar.repeat(chars.length);
}

// Context-aware substitute mode (TR/EN/DE) + clean remove pruning

function applyMatchCase(original, replacement, isTurkish = false, forceCap = false) {
  if (!replacement || !original) return replacement;
  const lettersOnly = original.replace(/[^\p{L}]/gu, '');
  if (!lettersOnly) return replacement;
  if (lettersOnly.length >= 2 && lettersOnly === lettersOnly.toUpperCase() && lettersOnly !== lettersOnly.toLowerCase()) {
    return isTurkish ? replacement.toLocaleUpperCase('tr-TR') : replacement.toUpperCase();
  }
  const firstLetterMatch = original.match(/\p{L}/u);
  if (forceCap || (firstLetterMatch && firstLetterMatch[0] === firstLetterMatch[0].toUpperCase() && firstLetterMatch[0] !== firstLetterMatch[0].toLowerCase())) {
    const firstUp = isTurkish ? replacement[0].toLocaleUpperCase('tr-TR') : replacement[0].toUpperCase();
    return firstUp + replacement.slice(1);
  }
  return replacement;
}

const _GOT_POPO_CONTEXT_RE = /(?:otur|d[üu][şs]|tekme|vur|tokat|[şs]aplak|a[ğg]r[ıi]|ac[ıi]y|[üu][şs][üu]|don(?:du|uyor|mu[şs])|pantolon|[şs]ort|kot|tayt|koltuk|sandalye|[üu]st[üu]|kald[ıi]r|salla|ka[şs][ıi]|çimdik|iğne)/iu;

const _DE_FEM_BEFORE_RE = /(?:^|[^\p{L}])(?:die|eine|diese|solche|welche|meine|deine|seine|ihre|unsere|totale|komplette|echte|verdammte|blöde|riesige|ganze|volle|reine|reinste|widerliche|alte|dumme)\s+$/iu;

function isEnglishPlural(compact) {
  if (/(?:ass|piss|less|ness|boss|loss|mess|fuss|cuss)$/.test(compact)) return false;
  return /(?:sses|ches|shes|xes|zes|ies|es|heads|holes|bags|wads|hats|wipes|clowns|faces|lickers|kissers|shots|sluts|(?:oy|oi)s|ers|ts|ks|ds|ps|gs|ns|ms|bs|ls|rs)$/.test(compact);
}

function harmonizeGotStem(lowerNorm, stem = 'arka', is3rd = false) {
  const rest = lowerNorm.replace(/^g[öo0*]t+/, '');
  if (!rest) return stem;
  if (rest === 'e') return stem + 'ya';
  if (rest === 'te') return stem + 'da';
  if (rest === 'ten') return stem + 'dan';
  if (rest === 'ü' || rest === 'u') return stem === 'popo' ? 'poposu' : 'arkası';

  const isRounded = (stem === 'popo');
  const harmBack = (seg) => {
    const kiIdx = seg.indexOf('ki');
    const head = kiIdx >= 0 ? seg.slice(0, kiIdx) : seg;
    const tail = kiIdx >= 0 ? seg.slice(kiIdx) : '';
    const mapped = isRounded
      ? head
          .replace(/e/g, 'a')
          .replace(/[iü]/g, 'u')
          .replace(/ö/g, 'o')
      : head
          .replace(/e/g, 'a')
          .replace(/[iü]/g, 'ı')
          .replace(/ö/g, 'o');
    return mapped + tail;
  };

  if (is3rd && /^[üu]n(?:[üue]|de(?:ki\p{L}*)?|den|[üu]n)?$/u.test(rest)) {
    const s3 = isRounded ? 'poposun' : 'arkasın';
    return s3 + harmBack(rest.slice(2));
  }
  if (rest.startsWith('ü') || rest.startsWith('u')) {
    return stem + harmBack(rest.slice(1));
  }
  return stem + harmBack(rest);
}

function harmonizeGotToArka(lowerNorm) {
  return harmonizeGotStem(lowerNorm, 'arka');
}

function harmonizeGotToPopo(lowerNorm) {
  return harmonizeGotStem(lowerNorm, 'popo');
}

const _TR_NOUN_STEM_RE = /^(?:g[e3]r[iı1!]\s*z[e3]k[aâ@4]l[ıi]|a4?pt[a@4]l|s[a@4]l[a@4][kğ]|ahma[kğ]|dangala[kğ]|mankafa|at\s?kafas[ıi]|beyinsiz|embesil|otuzbir(?:ci)?|dal\s*y[a@4]r+[a@4]*[kğ]|g[öo0*]?t+\s*lalesi|g[öo0*]?t+(?:veren|le[kğ]|ele[kğ]|o[sş]|osh)|[o0]r[o0u][s$][bp][uüv](?:n[ıiuü]n)?(?:\s+(?:[cç]ocu[ğgk](?:u|lar[ıi]?)|evla[dt](?:[ıi]|lar[ıi]?)|d[öo]l[üu]?|kuru(?:su|lar[ıi]?)))?|oç|p[iı1!*][çc](?:\s+(?:kuru(?:su|lar[ıi]?)|evla[dt](?:[ıi]|lar[ıi]?)|[cç]ocu[ğgk](?:u|lar[ıi]?)))?|p[e3]z[e3]v[e3]n[gk]|[gk][a@4]v[a@4][dt]|k[a@4]nc[ıi1!*][kğ]|k[a@4]hp[e3]|k[a@4]lt[a@4][kğ]|k[e3]v[a@4][sş$][e3]|f[a@4]h[iı1!*][sş$][e3]|y[a@4]v[sş$][a@4][kğ]|s[üu]rt[üu][kğ]|k[a@4][ş$][a@4]r|[iı1!*][bp]n[e3]|p[uü][sş]t|pust|godo[sş]|toto[sş]|o[ğg]lanc[ıi]|l[iı]bo[sş]|s[a@4]ks[o0]cu|[sş]erefsiz|cibill?iyetsiz|haysiyetsiz|namussuz)/u;

function inflectTrNoun(lower, stem, isFront) {
  const m = lower.match(_TR_NOUN_STEM_RE);
  if (!m) return stem;
  if (/(?:[cç]ocuklar|evlatlar|kurular)/.test(m[0])) return stem + (isFront ? 'ler' : 'lar');
  const emitStem = (sufOut) => {
    const base = (stem.endsWith('k') && /^[aıoueiöü]/.test(sufOut)) ? (stem.slice(0, -1) + 'ğ') : stem;
    return base + sufOut;
  };
  let suf = lower.slice(m[0].length);
  if (!suf || /\s/.test(suf)) return stem;
  // Normalize 3sg/buffer before case (e.g. ibne+siyle -> iyle, saksocu+ya -> e, lalesi+nden -> nden)
  if (/^l[ıiuü][kğ]/.test(suf)) {
    suf = suf.replace(/^l[ıiuü]([kğ])/, (_, c) => (isFront ? 'li' : 'lı') + c);
  } else if (/^[cç][ae]/.test(suf)) {
    suf = suf.replace(/^[cç][ae]/, isFront ? 'ce' : 'ca');
  } else if (/^s(?:[ıi]|i)yle$|^s(?:[ıi]|i)yla$/.test(suf)) {
    return emitStem(isFront ? 'iyle' : 'ıyla');
  } else if (/^y?[ae]$/.test(suf)) {
    return emitStem(isFront ? 'e' : 'a');
  } else if (/^[ny]?[ıiuü]$/.test(suf)) {
    return emitStem(isFront ? 'i' : 'ı');
  } else if (/^n?(?:dan|den|tan|ten)$/.test(suf)) {
    return emitStem(isFront ? 'den' : 'dan');
  } else if (/^n?(?:da|de|ta|te)$/.test(suf)) {
    return emitStem(isFront ? 'de' : 'da');
  } else if (/^n?[ıiuü]n$/.test(suf)) {
    return emitStem(isFront ? 'in' : 'ın');
  }
  const harm = isFront
    ? suf.replace(/a/g, 'e').replace(/[ıu]/g, 'i').replace(/o/g, 'ö')
    : suf.replace(/e/g, 'a').replace(/[iü]/g, 'ı').replace(/ö/g, 'o');
  return emitStem(harm);
}

const _TR_SIK_NOUN_BEFORE_RE = /(?:^|[^\p{L}])(?:bir|hiçbir|ne|şu|bu|o|her|senin|benim|onun|bizim|sizin|onların)\s+$/iu;

function conjugateMahvet(lowerNorm, afterLower, beforeLower = '') {
  const m = lowerNorm.match(/^(?:s[iı1!*]+k+|z[iı1!*]+k+)(.*)$/u);
  if (!m) return 'mahvet';
  const rest = m[1] || '';
  if (!rest) {
    return _TR_SIK_NOUN_BEFORE_RE.test(beforeLower) ? 'şey' : 'mahvet';
  }
  if (/^im(?:de|e|i|in)?$/.test(rest) && /^\s+(?:de[ğg]il|mi|m[ıi])\b/.test(afterLower)) {
    return rest === 'imde' ? 'umurumda' : 'umurum';
  }
  if (/^ik/.test(rest)) return 'bozuk';
  if (/^i[sş]/.test(rest)) {
    const tail = rest.replace(/^i[sş]/, '');
    const back = tail.replace(/e/g, 'a').replace(/i/g, 'ı').replace(/ü/g, 'u').replace(/ö/g, 'o');
    return 'yakınlaş' + back;
  }
  if (/^il/.test(rest)) {
    const tail = rest.replace(/^il/, '');
    const round = tail.replace(/e/g, 'a').replace(/[iü]/g, 'u').replace(/ö/g, 'o');
    return 'mahvol' + round;
  }
  if (/^ti[ğg]imin$/.test(rest) && /^\s+\p{L}/u.test(afterLower)) return 'berbat';
  if (/^im$/.test(rest) && /(?:^|[^\p{L}])ne\s+$/iu.test(beforeLower)) return 'şey';
  if (rest === 'i') return /^\s+tut/iu.test(afterLower) ? 'belayı' : 'şeyi';
  if (/^(?:im(?:i|e|in|de|den|le)?|in(?:i|e|in|de|den|iz(?:i|e|in|de|den)?)?|imiz(?:i|e|in|de|den)?|i(?:ni|ne|nin|nde|nden)?)$/.test(rest)) {
    return 'şey' + rest;
  }
  if (/^[aeıioöuü]/.test(rest)) return 'mahved' + rest;
  return 'mahvet' + rest;
}

function conjugateBatir(compact) {
  const rest = compact.replace(/^s[ıi1!*]+[çc]/, '');
  if (!rest) return 'batır';
  if (/^t([ıiuü].*)$/.test(rest)) return 'batırd' + rest.slice(1).replace(/^u/, 'ı').replace(/^ü/, 'i');
  if (/^(?:acak|m[ıi][sş]|ıyor|ma)/.test(rest)) return 'batır' + rest;
  if (/^ar/.test(rest)) return 'batırır' + rest.slice(2);
  if (/^ay[ıi]m/.test(rest)) return 'olacak iş değil';
  return 'mahvet';
}

let _subCacheIn = '';
let _subCacheOut = '';
function normalizeForSubLookup(word) {
  if (word === _subCacheIn) return _subCacheOut;
  const norm = normalizeWithOffsets(word);
  const base = norm ? norm.normText : word;
  let out = base
    .replace(/\u0130/g, 'i')
    .toLowerCase()
    .replace(/(?<=\p{L})[._/-]+(?=\p{L})/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(?:\p{L}\*){2,}\p{L}/gu, m => m.replace(/\*/g, ''));
  _subCacheIn = word;
  _subCacheOut = out;
  return out;
}

/** Computes a clean substitute for a matched profanity span (returns '' for pure filler tokens). */
function substituteMatchedString(word, fullText = '', startIndex = 0, endIndex = 0, context = null) {
  if (!word) return '';

  // 1. Check user-defined custom substitution (`word = replacement`)
  if (context && Array.isArray(context.customBlockedWords) && context.customBlockedWords.length > 0) {
    const { subMap } = getCustomBlockedData(context.customBlockedWords);
    if (subMap) {
      const normWord = normalizeWithOffsets(word);
      const lookup = (normWord ? normWord.normText : word)
        .replace(/\u0130/g, 'i')
        .replace(/\p{M}/gu, '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();
      if (subMap.has(lookup)) {
        return applyMatchCase(word, subMap.get(lookup));
      }
    }
  }

  // 2. YouTube auto-caption bracket placeholder `[ __ ]` -> remove cleanly
  if (/^\[\s*_+\s*\]$/.test(word.trim())) return '';

  const lower = normalizeForSubLookup(word);
  let compact = lower.replace(/ /g, '');
  const before = (typeof fullText === 'string' && startIndex > 0)
    ? fullText.slice(Math.max(0, startIndex - 32), startIndex).toLowerCase()
    : '';
  const after = (typeof fullText === 'string' && endIndex < fullText.length)
    ? fullText.slice(endIndex, Math.min(fullText.length, endIndex + 32)).toLowerCase()
    : '';

  const choose = (rep, isTr = false) => (rep ? applyMatchCase(word, rep, isTr) : '');
  const chooseDe = (rep) => (rep ? applyMatchCase(word, rep, false, true) : '');

  // --- TURKISH SUBSTITUTIONS (ZERO Allah / ZERO religious / ZERO lanet) ---
  if (/^(?:a4?|4)m+k+$|^(?:a4?|4)q+$|^skm$/.test(compact)) {
    return ''; // Pure Turkish sentence-filler curse -> cleanly drop
  }
  if (/^has+[iı1!*]*kt[iı1!*]*r/.test(compact)) {
    return choose('yok artık', true);
  }
  if (/^s[iı1!*]*kt[iı1!*]*r.*g[iı]t/.test(lower)) {
    return choose('defol git', true);
  }
  if (/^s[iı1!*]*(?:k|t)t[iı1!*]*r/.test(compact)) {
    return choose('hadi oradan', true);
  }
  if (/(?:ana|anne|baba|bac[ıi]|ebe|s[üu]lale|ecda[dt]|cedd|avra[dt]|z[üu]rriyet|cibilliyet|feri[sş]tah|soy|sop)/.test(lower)) {
    return choose('olacak iş değil', true);
  }
  if (/^(?:[a4â@]?m+(?:ın(?:a|dan|ı|da|ıza|ızdan|ızı|ızda)|in(?:a|dan|i|da))|a[ğg]z[ıi]na\s+s[ıi1!*]+[çc]|sok(?:ar|ay|tu)|s[ıi1!*]+[çc](?:ar|ay|t[ıi]?[ğg][ıi]?m)|koy?du(?:[ğg]?u)?m|kodum|[çc]akt[ıi][ğg][ıi]m)/.test(lower)) {
    if (/(?:[cç]ocu[ğgk]|evla[dt]|d[öo]l)/.test(lower)) return choose('terbiyesiz', true);
    if (/koy?du(?:[ğg]?u)?m(?:un)?$|kodumun$/.test(compact) && /^\s+\p{L}/u.test(after)) return choose('berbat', true);
    if (/koy(?:ay[ıi]m|[ıi]m)$/.test(compact)) {
      const isTrGenPre = /(?:bunun|senin|onun|şunun|işin|adamın|herifin|n[ıiuü]n|l[ae]r[ıi]n|['’][ıiuü]n)\s+$/iu.test(before);
      const hasPreClause = /\p{L}{2,}\s+$/u.test(before) && !isTrGenPre;
      if (hasPreClause && /^(?:$|[.!?,;:\n])/.test(after)) return choose('be', true);
      if (/^\s+\p{L}/u.test(after) && /(?:^|[.!?\n]\s*|-+\s*)$/.test(before)) return choose('olmaz olsun', true);
    }
    return choose('olacak iş değil', true);
  }
  if (/^[a4â]+m+(?:[ıi]n[aı]?)?k[o0](?:y|du)/.test(compact)) {
    if (/koy?du(?:[ğg]?u)?m(?:un)?$/.test(compact) && /^\s+\p{L}/u.test(after)) return choose('berbat', true);
    return choose('olacak iş değil', true);
  }
  if (/^s[ıi1!*]+[çc](?:$|t[ıiuü]|acak|m[ıi][sş]|ıyor|ar|ay[ıi]m|ma)/.test(compact)) {
    return choose(conjugateBatir(compact), true);
  }
  if (/^(?:s[iı1!*]+k|z[iı1!*]+k)/.test(compact) && !/^sk(?:er|ey|im|ti)/.test(compact)) {
    if (/(?:kafal|k[ıi]r[ıi][ğg]|bey[iı]nl|ko$)/.test(lower)) return choose('akılsız', true);
    if (/^s[iı1!*]+key[iı]m$/.test(compact) && /^\s+(?:b[öo]yle|[şs]u|bu|o)\b/iu.test(after)) {
      return choose('olmaz olsun', true);
    }
    return choose(conjugateMahvet(compact, after, before), true);
  }
  if (/^sk(?:er|ey|im|ti|ec|cm|sn|sz|tr)/.test(compact)) {
    if (/^sktr/.test(compact)) return choose('hadi oradan', true);
    if (/^skey[iı]m$/.test(compact) && /^\s+(?:b[öo]yle|[şs]u|bu|o)\b/iu.test(after)) {
      return choose('olmaz olsun', true);
    }
    return choose(conjugateMahvet('si' + compact.slice(1), after, before), true);
  }
  if (/^g[öo0*]t/.test(compact) || /^gt(?:veren|lek|elek|nde|nden|ne|ten)/.test(compact)) {
    if (/^g[öo0*]?t+\s*(?:veren|lek|elek|o[sş]|osh|lale|deli[ğg]|o[ğg]lan|k[ıi]l[ıi])/.test(lower)) {
      return choose(inflectTrNoun(lower, 'terbiyesiz', true), true);
    }
    if (/^g[öo0*]t+$/.test(compact)) {
      if (/^\s+herif\b/iu.test(after)) return choose('kaba', true);
      if (/(?:[şs]i[şs]ko|koca|pis|adi|kötü|aptal|salak)\s+$/iu.test(before)) return choose('terbiyesiz', true);
    }
    const fixedGot = compact.startsWith('gt') ? ('göt' + compact.slice(2)) : compact;
    const usePopo = _GOT_POPO_CONTEXT_RE.test(before) || _GOT_POPO_CONTEXT_RE.test(after);
    const is3rd = /(?:(?:onun|bunun|şunun|adamın|herifin|karının|kadının|çocuğun|elemanın)|\p{L}+(?:['’]?[ıiuü]n))\s+$/iu.test(before) && !/senin\s+$/iu.test(before);
    return choose(harmonizeGotStem(fixedGot, usePopo ? 'popo' : 'arka', is3rd), true);
  }
  if (/^[td][a@4][sş$]+[a@4][kğg]/.test(compact)) {
    if (/^\s+(?:m[ıi]\s+)?ge[çc]/.test(after)) return choose('dalga', true);
    return choose('şey', true);
  }
  if (/^dal\s*y[a@4]r+[a@4]*[kğgm]/.test(lower)) {
    return choose(inflectTrNoun(lower, 'terbiyesiz', true), true);
  }
  if (/^y[a@4]r+[a@4]*[kğgm]|^[a4]m[cç][ıi1!*u][kğg]/.test(compact)) {
    if (/^[a4]m[cç][ıi1!*u][kğg]/.test(compact) && /^\s+a[ğg][ıi]zl[ıi]/iu.test(after)) {
      return choose('kaba', true);
    }
    return choose('şey', true);
  }
  if (/^b[o0]k/.test(compact)) {
    if (/^b[o0]ktan/.test(compact)) return choose('berbat', true);
    if (/^b[o0]ka$/.test(compact)) {
      if (/^\s+sar/iu.test(after)) return choose('sarpa', true);
      if (/(?:^|[^\p{L}])bir\s+$/iu.test(before) && /^\s+yara/iu.test(after)) return choose('işe', true);
      return choose('çöpe', true);
    }
    if (/^b[o0]ku$/.test(compact) && /^\s+ye/iu.test(after)) return choose('ayvayı', true);
    if (/^b[o0]kunu$/.test(compact) && /^\s+[çc][ıi]kar/iu.test(after)) return choose('suyunu', true);
    if (/^\s+gibi\b/.test(after)) return choose('çok kötü', true);
    if (/(?:^|[^\p{L}])(?:bir|hiçbir|her)\s+$/iu.test(before)) {
      return choose(/^b[o0]ku$/.test(compact) ? 'şeyi' : 'şey', true);
    }
    if (/^b[o0]ku$/.test(compact)) return choose('çöpü', true);
    return choose('çöp', true);
  }
  if (/^d[öo0]l/.test(compact)) {
    if (/israf/.test(lower)) return choose('terbiyesiz', true);
    return choose('şey', true);
  }
  if (/^s[a@4]ks[o0]+(?:y[au]|yu|da|dan)?$/.test(compact)) {
    if (/y[au]$/.test(compact)) return choose('terbiyesizliğe', true);
    if (/yu$/.test(compact)) return choose('terbiyesizliği', true);
    if (/da$/.test(compact)) return choose('terbiyesizlikte', true);
    if (/dan$/.test(compact)) return choose('terbiyesizlikten', true);
    return choose('terbiyesizlik', true);
  }
  if (/^otuzbirci/.test(compact)) {
    return choose(inflectTrNoun(lower, 'terbiyesiz', true), true);
  }
  if (/^otuzbir/.test(compact)) {
    return choose(inflectTrNoun(lower, 'saçmalık', false), true);
  }
  if (/^(?:[o0]r[o0u][s$][bp][uüv]|oç|ocl|oco|p[iı1!*][çc]|p[e3]z[e3]v[e3]n|[gk][a@4]v[a@4][dt]|k[a@4]nc[ıi1!*][kğg]|k[a@4]hp[e3]|k[a@4]lt[a@4][kğg]|k[e3]v[a@4][sş$][e3]|f[a@4]h[iı1!*][sş$][e3]|y[a@4]v[sş$][a@4][kğg]|s[üu]rt[üu]k|k[a@4][ş$][a@4]r|[iı1!*][bp]n[e3]|p[uü][sş]t|pust|godo[sş]|toto[sş]|o[ğg]lanc|libo[sş]|s[a@4]ks[o0]cu|[sş]erefsiz|cibill?iyetsiz|veled|ito[ğg]lu|haysiyetsiz|namussuz)/.test(compact)) {
    return choose(inflectTrNoun(lower, 'terbiyesiz', true), true);
  }
  if (/^(?:g[e3]r[iı1!]\s*z[e3]k[aâ@4]l[ıi]|a4?pt[a@4]l|s[a@4]l[a@4][kğ]|ahma[kğ]|dangala[kğ]|mankafa|at\s?kafas|beyinsiz|embesil)/.test(lower)) {
    return choose(inflectTrNoun(lower, 'akılsız', false), true);
  }

  // --- GERMAN SUBSTITUTIONS (gender, compound & inflection aware) ---
  const deAdj = (stem, w) => {
    const m = w.match(/(en|er|es|em|e)$/);
    return stem + (m ? m[1] : '');
  };
  if (/^(?:ober|voll|super|mega|riesen|haupt)?[a4ä]rsch/.test(compact)) {
    const mArschFrei = compact.match(/^(?:[a4ä]rschloch|[a4ä]rsch)frei(e|en|er|es|em)?$/);
    if (mArschFrei) return choose('ekelfrei' + (mArschFrei[1] || ''));
    if (/treten/.test(compact)) return chooseDe('ärger');
    if (/l[öo0]e?ch/.test(compact)) return chooseDe('ekel');
    if (/(?:geige|krampe)/.test(compact)) return chooseDe(compact.endsWith('n') ? 'nervensägen' : 'nervensäge');
    if (/(?:gesicht|kriecher|fick)/.test(compact)) return chooseDe(/bl[öo]d\w*\s+$/.test(before) ? 'trottel' : 'blödmann');
    if (/(?:^|[^\p{L}])(?:du|eingebildeter|blöder|dummer|verdammter|arroganter)\s+$/iu.test(before)) return chooseDe('ekel');
    return chooseDe('hintern');
  }
  if (/^ver[a@4]rsch/.test(compact)) {
    const rest = compact.replace(/^ver[a@4]rsch/, '');
    if (rest === 'en') return choose('veralbern');
    if (rest === 't') return choose('veralbert');
    return choose('veralber' + rest);
  }
  if (/^sch[e3][i1!](?:[ßβ]|[s$]{2,})/.test(compact)) {
    if (/egal$/.test(compact)) return choose('völlig egal');
    if (/ach\s+du\s+$/.test(before)) {
      return (word.length >= 2 && word === word.toUpperCase()) ? 'MEINE GÜTE' : 'meine Güte';
    }
    if (/en$/.test(compact) && word[0] === word[0].toLowerCase()) return choose('machen');
    if (/t$/.test(compact) && word[0] === word[0].toLowerCase()) return choose('macht');
    if (/^\s+\p{L}/u.test(after) && word[0] === word[0].toLowerCase()) return choose('miese');
    if (_DE_FEM_BEFORE_RE.test(before)) return chooseDe('katastrophe');
    return chooseDe('mist');
  }
  if (/^(?:be|ge|an|ver)sch[i1!](?:[ßβ]|[s$]{2,})/.test(compact)) {
    const tail = compact.replace(/^(?:be|ge|an|ver)sch[i1!](?:[ßβ]|[s$]{2,})(?:en)?/, '');
    return choose(deAdj('mies', tail));
  }
  const mFickFrei = compact.match(/^f[i1!*]ckfrei(e|en|er|es|em)?$/);
  if (mFickFrei) return choose('stressfrei' + (mFickFrei[1] || ''));
  if (/^f[i1!*]ck(?:fresse|fehler)/.test(compact)) {
    return chooseDe(/bl[öo]d\w*\s+$/.test(before) ? 'trottel' : 'blödmann');
  }
  if (/^(?:mutter|kopf|ab|ver)?f[i1!*]ck|^(?:kopf|ab)?gef[i1!*]ckt|^abgefuckt/.test(compact) && (!/^f\*ck/.test(compact) || /^\s+(?:dich|euch)\b/.test(after) || (context && context.pageLang && context.pageLang.startsWith('de') && !/(?:ing|ed|ers?|wit|ery|boy|tard|off)$/.test(compact) && !/(?:what\s+the|holy|gives?\s+a)\s+$/.test(before)))) {
    if (/^\s+euch\b/.test(after) && /t$/.test(compact)) return choose('verzieht');
    if (/^\s+(?:dich|euch)\b/.test(after)) return choose('verzieh');
    if (/^(?:verf[i1!*]ckt|abgefuckt)(?:en|er|es|em|e)$/.test(compact)) return choose(deAdj('mies', compact));
    if (/^verf[i1!*]ckt$/.test(compact) && /^\s+\p{L}/u.test(after)) return choose('echt');
    if (/gef[i1!*]ckt|abgefuckt/.test(compact)) return choose('ruiniert');
    if (/en$/.test(compact)) return choose(/(?:sie|ihn|sich|mich|dich|uns|euch)\s+$/.test(before) ? 'machen' : 'vermasseln');
    if (/e$/.test(compact)) return choose('mache');
    if (/t$/.test(compact)) return choose('macht');
    return choose('vergiss');
  }
  if (/^hurensohn|^hurens[öo]/.test(compact)) {
    return chooseDe(/s(?:ö|oe)hn/.test(compact) ? 'idioten' : 'idiot');
  }
  if (/^hundes(?:ohn|[öo]hn)/.test(compact)) {
    return chooseDe(/öhn/.test(compact) ? 'fieslinge' : 'fiesling');
  }
  if (/^(?:hure|f[o0]tz|schlamp|nutte)/.test(compact)) {
    if (/ig/.test(compact)) return choose('unordentlich');
    return chooseDe('unverschämte');
  }
  if (/^mistst[üu]ck/.test(compact)) return chooseDe('biest');
  if (/^(?:mistkerl|mistvieh|schweinehund|sauhund|sackgesicht|hackfresse|schwanzlutscher|schlappschwanz)/.test(compact)) {
    if (/hackfresse|schlappschwanz/.test(compact)) return chooseDe('nervensäge');
    return chooseDe(/bl[öo]d\w*\s+$/.test(before) ? 'trottel' : 'blödmann');
  }
  if (/^schwuchtel/.test(compact)) {
    return chooseDe(/n$/.test(compact) ? 'nervensägen' : 'nervensäge');
  }
  if (/^drecks/.test(compact)) {
    if (/drecks(?:s?au|s?äue|fotze|hure|köter)/.test(compact)) return chooseDe('nervensäge');
    if (/dreckspinto/.test(compact)) return chooseDe('schrottkarre');
    if (/drecks(?:loch|pack|schwein)/.test(compact)) return chooseDe('ärgernis');
    return chooseDe('fiesling');
  }
  if (/^pimmel/.test(compact)) return chooseDe('ding');
  if (/^schwanz(?:es)?$/.test(compact)) {
    return /(?:^|[^\p{L}])du\s+$/iu.test(before) ? chooseDe('ekel') : chooseDe('ding');
  }
  if (/^(?:ge|ver)w[i1!*]chst/.test(compact)) {
    return choose(deAdj('mies', compact));
  }
  if (/^(?:ab|fertig|flach|rum|voll|ein)?w[i1!*]chs/.test(compact)) {
    if (/ern$/.test(compact)) return chooseDe('blödmännern');
    if (/ers$/.test(compact)) return chooseDe('blödmanns');
    if (/er$/.test(compact)) return chooseDe(/bl[öo]d\w*\s+$/.test(before) ? 'trottel' : 'blödmann');
    if (/ten$/.test(compact)) return choose('pfuschten');
    if (/te$/.test(compact)) return choose('pfuschte');
    if (/st$/.test(compact)) return choose(/^\s+du\b/.test(after) ? 'pfuschst' : 'pfuscht');
    if (/t$/.test(compact)) return choose('pfuscht');
    if (/e$/.test(compact)) return choose('pfusche');
    return choose('pfuschen');
  }
  if (/^(?:ver|an|be)p[i1!*]ss/.test(compact)) {
    if (/^verp[i1!*]ss$/.test(compact)) return choose('verzieh');
    if (/en$/.test(compact)) return choose('verziehen');
    return choose('verdrückt');
  }
  if (/^p[i1!*]ss(?:ern?|en|t|nelk)/.test(compact)) {
    if (/er/.test(compact)) return chooseDe(/bl[öo]d\w*\s+$/.test(before) ? 'trottel' : 'blödmann');
    return choose('pinkeln');
  }
  if (/^hirnkacke/.test(compact)) return chooseDe('unsinn');
  if (/^kackcity$/.test(compact)) return chooseDe('müllstadt');
  if (/^gek[a@4]ckt/.test(compact)) return choose('gemacht');
  if (/^bek[a@4]ckt(?:en|er|es|em|e)$/.test(compact)) return choose(deAdj('mies', compact));
  if (/^(?:ver|be)k[a@4]ck/.test(compact)) return choose('vermasselt');
  if (/^k[a@4]ck/.test(compact)) {
    if (/en$/.test(compact)) return choose('machen');
    if (_DE_FEM_BEFORE_RE.test(before)) return chooseDe('panne');
    return chooseDe('mist');
  }
  if (/^missgeburt/.test(compact)) return chooseDe(compact.endsWith('en') ? 'katastrophen' : 'katastrophe');
  if (/^(?:vollidiot|dummk[oö]pf|spast|kanak)/.test(compact)) return chooseDe('trottel');

  // --- ENGLISH SUBSTITUTIONS (collocation & inflection aware, zero religious words) ---
  if (/^w[._-]?t[._-]?f$/.test(compact)) return choose('what the heck');
  if (/^s[._-]?t[._-]?f[._-]?u$/.test(compact)) return choose('be quiet');
  if (/^g[._-]?t[._-]?f[._-]?o$/.test(compact)) return choose('get out');
  if (/^l[._-]?m[._-]?f[._-]?a[._-]?o$/.test(compact)) return choose('lol');
  if (/^omfg$/.test(compact)) return choose(/^\s*,?\s*no\s+way\b/.test(after) ? 'whoa' : 'no way');

  // Pre-masked star tokens checked before star-stripping collapses s**t -> st
  if (/[*#]/.test(word)) {
    const rawNorm = normalizeWithOffsets(word);
    const rawLower = (rawNorm ? rawNorm.normText : word).replace(/\u0130/g, 'i').toLowerCase();
    if (/^f\*{2,}(?:ing|in|ers?|ed|s)?$/.test(rawLower)) {
      compact = 'fuck' + rawLower.replace(/^f\*{2,}/, '');
    } else {
      if (/^sh\*tt(?:y|ier|iest)/.test(rawLower)) return choose(rawLower.endsWith('iest') ? 'worst' : (rawLower.endsWith('ier') ? 'worse' : 'awful'));
      if (/^(?:s\*{2}t|sh\*{2}|sh\*t|s\*it|s\*{3,})/.test(rawLower)) return choose('crap');
      if (/^b\*{2,}/.test(rawLower)) return choose('baddie');
      if (/^c\*{2,}|^c\*nt/.test(rawLower)) return choose(rawLower.endsWith('k') ? 'thing' : 'jerk');
      if (/^d\*{2,}|^d\*ck/.test(rawLower)) return choose('jerk');
      if (/^a\*{3,}$/.test(rawLower)) return choose('jerk');
      if (/^p\*{2,3}y/.test(rawLower)) return choose(/(?:(?:is|are|am|was|were|being|such)\s+(?:a\s+)?|total\s+|little\s+)$/.test(before) ? 'coward' : 'stuff');
      if (/^a\*+shole/.test(rawLower)) return choose(isEnglishPlural(rawLower) ? 'jerks' : 'jerk');
      if (/^m[*#]{3,6}f[*#]{3,7}/.test(rawLower)) return choose(rawLower.endsWith('s') ? 'jerks' : 'jerk');
    }
  }

  // f-word family (suffix-first for -ed/-ing compounds like butt-fucked, object-aware for gerunds)
  if (/^(?:(?:m[o0]th[e3]r|cluster|mind|bum|dumb|rat|tit|face|skull|finger|butt)?(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)|f+[u*v@0]+c{2}b[o0][i1]|m[o0]f[o0])/.test(compact)) {
    if (/^f[u*]ckery$/.test(compact)) return choose('nonsense');
    if (/^f[u*v@0y#]*c?kloads?$/.test(compact)) return choose(isEnglishPlural(compact) ? 'tons' : 'ton');
    if (/^\s+(?:dich|euch)\b/.test(after)) return choose('verzieh');
    if (/ed$/.test(compact)) {
      if (/^butt/.test(compact)) return choose('screwed');
      if (/^\s+up\b/.test(after)) return choose('messed');
      if (/^\s+over\b/.test(after)) return choose('screwed');
      if (/\b(?:i|you|we|they|he|she)\s+$/.test(before) && /^(?:$|[.!?,;:\n])/.test(after)) return choose('hooked up');
      return choose('ruined');
    }
    if (/ing$|in'?$/.test(compact)) {
      if (/^\s+(?:up|around|with)\b/.test(after)) return choose('messing');
      if (isGerundFucking(before, after)) return choose('screwing');
      return choose('freaking');
    }
    if (/^butt\s*f/.test(lower)) return choose('screw');
    if (/^(?:cluster|mind)f/.test(compact)) return choose('mess');
    if (/^(?:m[o0]th[e3]r|m[o0]f[o0])|c{2}b[o0][i1]s?$|(?:f|ph)(?:[u*v@0y#]*c?k|x+k)(?:er|head|face|tard|wit|boy)s?$/.test(compact)) {
      return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
    }
    if (/(?:\b(?:what|who|where|when|why|how)(?:ever)?\s+the|\bas)\s+$/.test(before)) return choose('heck');
    if (/\b(?:says|said|say|saying|yelled|shouted|screamed|whispered|replied|answered)(?:,\s*["“']|\s+)$/.test(before) && /^\s+(?:you|y'all|him|her|them|it|that|this)\b/.test(after)) return choose('darn');
    if (/give[s]?\s+a\s+$|gave\s+a\s+$/.test(before)) return choose('darn');
    if (/holy\s+$/.test(before)) return choose('cow');
    if (/^\s+off\b/.test(after)) return choose('buzz');
    if (/^\s+(?:(?:it|this|that|them|him|her|things|everything)\s+)?up\b|^\s+(?:around|with)\b/.test(after)) return choose('mess');
    if (/^\s+(?:her|him|it|that|this|you|y'all|them|me|all|off)\b/.test(after)) return choose('screw');
    if (/^(?:$|[.!?,;:\n])/.test(after) && !/\b(?:to|can|can't|cannot|could|will|won't|would|should|do|don't|does|did|didn't|gonna|gotta|wanna|not|just|a|the|no|you|they|we|i|he|she)\s+$/.test(before)) {
      return choose('darn');
    }
    return choose('screw');
  }

  // shit family (suffix-first for bullshitting/shitload, context-aware stuff/anything/things)
  if (/^(?:(?:bull|horse|dip|bat|ape|slap|dog|chicken|jack|cat|gob)?sh[i1!*y]+t|s\*{2}t|sh\*{2})/.test(compact)) {
    if (/^bullsh[i1!*y]+tt?ing$/.test(compact)) return choose('bluffing');
    if (/^bullsh[i1!*y]+t$/.test(compact) && /\bthe\s+$/.test(before) && /^\s+\p{L}/u.test(after)) return choose('lame');
    if (/^(?:bull|horse)/.test(compact)) return choose('nonsense');
    if (/^ape/.test(compact)) return choose('wild');
    if (/^sh[i1!*y]+t(?:load|ton)s?$/.test(compact)) return choose(isEnglishPlural(compact) ? 'tons' : 'ton');
    if (/^sh[i1!*y]+tsburgh$/.test(compact)) return choose('Dumpville');
    if (/^(?:dip|gob)|(?:head|bag|heel|stick)s?$/.test(compact)) return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
    if (/shittier/.test(compact)) return choose('worse');
    if (/shittiest/.test(compact)) return choose('worst');
    if (/shitty/.test(compact)) return choose('awful');
    if (/shitting/.test(compact)) return choose('kidding');
    if (/holy\s+$/.test(before)) return choose('cow');
    if (/no\s+$/.test(before)) return choose('kidding');
    if (/piece\s+of\s+$/.test(before)) return choose('junk');
    if (/full\s+of\s+$/.test(before)) return choose('nonsense');
    if (/give[s]?\s+a\s+$|gave\s+a\s+$/.test(before)) return choose('darn');
    if (/(?:\b(?:don't|doesn't|didn't|ain't|never|not|cannot|can't|won't)\s+(?:mean|got|have|know|do|say|see|hear|care|owe)|\bit\s+ain't)\s+$/.test(before)) {
      return choose('anything');
    }
    if (/\b(?:he's|she's|you're|i'm|is|are|was|were|be|being|an?|such|what|total|little)\s+(?:(?:fucking|freaking)\s+)?dumb\s+$/.test(before)) {
      return choose('jerk');
    }
    if (/(?:^|[.!?\n]\s*)$/.test(before) && /^\s+(?:can|could|will|would|might|may|should|must|happens?|gets?|goes?|went|is|was)\b/.test(after)) {
      return choose('things');
    }
    if (/(?:\b(?:my|your|his|her|their|our|buy|buying|bought|steal|stealing|stole|swipe|swiping|swiped|throw|throwing|threw|cheapest|best|worst|sneaky|weird|good|bad|new|old)\s+(?:(?:them|him|her|me|you)\s+)?|'s\s+)$/.test(before)) {
      return choose('stuff');
    }
    return choose('crap');
  }

  // ass / arse / asshole / butthole / bumhole family
  if (/^(?:(?:dumb|fat|jack|smart|bad|lazy|tight|dead|head|bitch|punk|ugly|candy|cheap|hard)?[a4][s$*]{2,}|[a4@][s$*]{2,}h[o0*]le|(?:butt|bum)h[o0*]le|[a4]rse|a-?h[o0*]le|a\*{2}hole)/.test(compact)) {
    if (/^bad[a4][s$*]{2,}$/.test(compact)) return choose('awesome');
    if (/(?:hole|hat|wipe|clown|face|lick|kiss|bag|head|wad|dumb|jack|fat|smart|bitch|butt|bum)/.test(compact)) {
      return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
    }
    if (/(?:you\s+are\s+an?\s+|such\s+an?\s+|what\s+an?\s+|he\s+is\s+an?\s+|she\s+is\s+an?\s+|\ban\s+)$/.test(before)) return choose('jerk');
    if (/^\s+move\b/.test(after)) return choose('terrible');
    return choose('rear');
  }

  // bitch family
  if (/^(?:sons?\s+of\s+(?:a\s+(?:(?:f[u*v@0y#]*c?k(?:ing|in'?)|goddamn|damn)\s+)?)?|sonuva|sum)?b[i1!*]*(?:t|[ao]t?)?c?h|^b\*{2,3}/.test(lower)) {
    if (/^(?:sons?\s+of|sonuva|sum)/.test(lower)) {
      if (/f[u*v@0y#]*c?k(?:ing|in'?)/.test(lower)) return choose('freaking jerk');
      return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
    }
    if (/ing$/.test(compact)) return choose('complaining');
    if (/iest$/.test(compact)) return choose('snarkiest');
    if (/ier$/.test(compact)) return choose('snarkier');
    if (/y$/.test(compact)) return choose('snarky');
    return choose(isEnglishPlural(compact) ? 'baddies' : 'baddie');
  }

  // dick / cock / prick (verbal dicked/gonna dick handled before noun fallback)
  if (/^d[i1!*]ck|^d\*{2}[kn]/.test(compact)) {
    if (/less$/.test(compact)) return choose('clueless');
    if (/ed$/.test(compact)) return choose('messed with');
    if (/\b(?:gonna|to|will|won't|would|can|can't|don't|didn't)\s+$/.test(before)) return choose('mess with');
    if (/\b(?:my|his|your|their|our|her|its|big|small|tiny)\s+$/.test(before) && !/(?:head|wad|bag|face|weed)/.test(compact)) {
      return choose('thing');
    }
    return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
  }
  if (/^c[o0*]ck|^c\*{2}k/.test(compact)) {
    if (/^c[o0*]cked$/.test(compact)) return choose('messed');
    if (/ing$/.test(compact) && /^\s*,?\s*\p{L}/u.test(after)) return choose('freaking');
    if (/(?:suck|head|bite|gobbl|wombl|block)/.test(compact)) return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
    return choose('thing');
  }
  if (/^pr[i1!*]ck/.test(compact)) return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');

  // pussy / cunt / tits / boobs / whore / slut
  if (/^(?:p[uv@0][s$*]{2}[ye3i1!]|p\*[s$*]{2}(?:y|ies))/.test(compact)) {
    if (/(?:(?:is|are|am|was|were|being|such)\s+(?:a\s+)?|total\s+|little\s+)$/.test(before)) {
      return choose(isEnglishPlural(compact) ? 'cowards' : 'coward');
    }
    return choose('stuff');
  }
  if (/^c[u*v0]nt|^c\*{2}t/.test(compact)) return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
  if (/^(?:t[i1!*]t|b[o0]{2,}b)/.test(compact)) return choose('chest');
  if (/^(?:wh[o0*]r|(?:cum)?sl[u*v0]t|sk[a@4]nk|cumdump)/.test(compact)) {
    return choose(isEnglishPlural(compact) ? 'creeps' : 'creep');
  }
  if (/^cumbag/.test(compact)) return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
  if (compact === 'cum') {
    return /\b(?:gonna|to|can|will|might|would|could|should|may|must|just|about\s+to|trying\s+to|going\s+to|wanna|gotta|not|don't|didn't|won't|can't)\s+$/i.test(before)
      ? choose('finish')
      : choose('stuff');
  }
  if (/^(?:cum(?:shot|ming)|jizz)/.test(compact)) return choose('stuff');
  if (/^blowjob/.test(compact)) return choose(isEnglishPlural(compact) ? 'favors' : 'favor');
  if (/^dildo/.test(compact)) return choose(/s$/.test(compact) ? 'toys' : 'toy');
  if (/^boner/.test(compact)) return choose(isEnglishPlural(compact) ? 'problems' : 'problem');
  if (/^testicle/.test(compact)) return choose('anatomy');
  if (/^(?:jack|jerk)(?:off|ing\s*off)/.test(compact)) {
    return choose(/ing/.test(compact) ? 'messing around' : (isEnglishPlural(compact) ? 'jerks' : 'jerk'));
  }

  // damn / goddamn / piss / bollocks / insults / slurs
  if (/^(?:g[o0]d)?d[a@4*]m/.test(compact)) {
    if (/ed$/.test(compact)) return choose('darned');
    return choose('darn');
  }
  if (/^p[i1!*]ss/.test(compact)) {
    if (/off$/.test(compact)) return choose('get lost');
    if (/ed$/.test(compact)) {
      if (/^\s+(?:on|in|into|all\s+over|himself|herself|myself|his|her|their)\b/.test(after)) return choose('peed');
      if (/^\s+off\b/.test(after)) return choose('ticked');
      return choose('annoyed');
    }
    if (/ing$/.test(compact)) return choose('ticking');
    if (/^\s+off\b/.test(after)) return choose('buzz');
    if (/head/.test(compact)) return choose('jerk');
    return choose('pee');
  }
  if (/^b[o0]ll[o0]cks$/.test(compact)) return choose('nonsense');
  if (/^(?:b[a@4*]st[a@4*]rd|d[o0]uche|w[a@4]nk|tw[a@4*]t|bellend|tosser|kn[o0]b|bugger|scumbag)/.test(compact)) {
    return choose(isEnglishPlural(compact) ? 'jerks' : 'jerk');
  }
  if (/^(?:re|lib)t[a@4]rd/.test(compact)) return choose(compact.endsWith('ed') ? 'foolish' : 'fool');
  if (/^(?:n[i1!*]gg|f[a@4]g)/.test(compact)) return choose(isEnglishPlural(compact) ? 'people' : 'person');

  // Safe neutral fallback
  return '';
}

// Unified multi-word & frozen-idiom resolver (bucketed by stem prefix for O(1) fast-path dispatch)
const _F_BARE_RE = /^(?:(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)|f\*{2,})$/;
const _F_ING_RE = /^(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)(?:ing|in'?)$/;
const _F_ED_RE = /^(?:(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)ed|f\*{2,}ed)$/;
const _SHIT_BARE_RE = /^(?:sh[i1!*y]+t|s\*{2}t|sh\*{2})$/;
const _EN_IDIOM_BUCKETS = {
  f: [
    { w: _F_BARE_RE, pre: /\bas\s+$/i, extPre: /(\bas\s+)$/i, sub: 'heck', cln: '' },
    { w: _F_BARE_RE, pre: /\b(?:what|who|where|when|why|how)(?:ever)?\s+the\s+$/i, sub: 'heck', clnWhThe: true },
    { w: _F_BARE_RE, pre: /\b\p{L}+(?:\s+(?:him|her|them|me|you|us|it))?\s+the\s+$/iu, post: /^\s+(?:up|down|out|outta|away|off|back|over|on|in)\b/i, extPre: /(\bthe\s+)$/i, sub: 'heck', cln: '' },
    { w: _F_BARE_RE, pre: /\b(?:get|getting|got)\s+the\s+$/i, post: /^(?:\.\.\.|[.!?,;:\n]|$)/i, extPre: /(\bthe\s+)$/i, sub: 'heck', cln: 'out' },
    { w: _F_BARE_RE, pre: /(?:^|[.!?\n]\s*|-\s*|(?:<[a-z][^>]*>|\{\\[^}]+\})\s*)the\s+$/i, extPre: /(\bthe\s+)$/i, sub: 'heck', cln: 'what', capFromPre: true },
    { w: _F_BARE_RE, post: /^(\s+all)(?=$|[^\p{L}\p{N}])/iu, extPost: true, sub: 'nothing at all', cln: 'nothing at all' },
    { w: _F_BARE_RE, post: /^(-ups?)(?=$|[^\p{L}\p{N}])/iu, extPost: true, sub: 'mess-up', cln: 'mess-up', pluralPost: true },
    { w: _F_BARE_RE, pre: /\ban?\s+$/i, post: /^(-it)(?=$|[^\p{L}\p{N}])/iu, extPost: true, sub: 'screw-it', cln: 'screw-it' },
    { w: _F_BARE_RE, pre: /\bsick\s+$/i, extPre: /(\bsick\s+)$/i, sub: 'sicko', cln: 'sicko', extPreSub: true },
    { w: _F_ING_RE, pre: /\bholy\s+$/i, post: /^(\s+(?:sh[i1!*y]+t|f[u*v@0y#]*c?k))(?=$|[^\p{L}\p{N}])/iu, extPre: /(\bholy\s+)$/i, extPreSub: true, extPost: true, sub: 'oh boy', cln: '' },
    { w: _F_ING_RE, post: /^(\s+A)(?=$|[^\p{L}\p{N}])/u, extPost: true, sub: 'heck yeah', cln: 'heck yeah' }
  ],
  s: [
    { w: _SHIT_BARE_RE, pre: /\bthe\s+$/i, post: /^\s+out\s+of\b/i, sub: 'heck', cln: 'heck' },
    { w: _SHIT_BARE_RE, pre: /\b(?:shoot|shooting|shot)\s+the\s+$/i, sub: 'breeze', cln: 'breeze' },
    { w: _SHIT_BARE_RE, pre: /\b(?:talk|talking|talked)\s+$/i, sub: 'trash', cln: 'trash' },
    { w: _SHIT_BARE_RE, pre: /\b(?:eat|eating|ate)\s+$/i, sub: 'dirt', cln: 'dirt' },
    { w: _SHIT_BARE_RE, pre: /\bdeep\s+$/i, sub: 'trouble', cln: 'trouble' },
    { w: _SHIT_BARE_RE, pre: /\b(?:i|you|he|she|we|they|would|will|almost|nearly)\s+$/i, post: /^\s+a\s+brick\b/i, sub: 'dropped', cln: 'dropped' },
    { w: _SHIT_BARE_RE, post: /^([-\s]tons?)(?=$|[^\p{L}\p{N}])/iu, extPost: true, sub: 'ton', cln: 'ton', pluralPost: true },
    { w: _SHIT_BARE_RE, pre: /\bdumb-$/i, post: /^\s+\p{L}/u, extPre: /(-)$/i, extPreSub: true, sub: '', cln: '' }
  ],
  p: [
    { w: /^p[i1!*]ss$/, pre: /\bthe\s+$/i, post: /^\s+out\s+of\b/i, sub: 'heck', cln: 'heck' }
  ],
  d: [
    { w: /^d[i1!*]ck$/, pre: /\b(?:do|doing|did|done)\s+(?:(?:f[u*v@0y#]*c?k(?:ing|in'?)|freaking)\s+)?$/i, sub: 'nothing', cln: 'nothing' }
  ]
};

const _DE_BLOD_ACC_RE = /(?:^|[^\p{L}])(?:den|dem|diesen|dieser|verdammten|meinen|meiner|deinen|deiner|seinen|seiner|ihren|ihrer|unseren|unserer|einer|keiner)\s+$/iu;
const _DE_BLOD_NEUT_RE = /(?:^|[^\p{L}])(?:ein|mein|dein|sein|ihr|unser|kein)\s+$/iu;
function deScheissAdj(before) {
  if (_DE_BLOD_ACC_RE.test(before)) return 'blöden';
  if (_DE_BLOD_NEUT_RE.test(before)) return 'blödes';
  return 'blöde';
}

function resolveIdiomOp(fullText, startIndex, endIndex, word, compact, isClean) {
  const c0 = compact[0];
  if (c0 !== 'f' && c0 !== 'p' && c0 !== 's' && c0 !== 'd' && c0 !== 'b') return null;

  const hasStr = typeof fullText === 'string';
  const beforeStart = (hasStr && startIndex > 0) ? Math.max(0, startIndex - 96) : 0;
  const before = (hasStr && startIndex > 0) ? fullText.slice(beforeStart, startIndex) : '';
  const after = (hasStr && endIndex < fullText.length) ? fullText.slice(endIndex, Math.min(fullText.length, endIndex + 96)) : '';
  const atWordB = (m) => m && (beforeStart === 0 || m.index > 0 || !/[\p{L}\p{N}_]/u.test(fullText[beforeStart - 1]));

  // Shared multi-word idioms (EN / DE / TR), fast-gated on first letter
  if (c0 === 'd' && /^d[a@4*]mn?$/.test(compact)) {
    const mGod = before.match(/(\bgod[-\s]+(?:f[u*v@0y#]*c?k(?:ing|in'?)[-\s]+)?)$/i);
    if (atWordB(mGod)) {
      const mIt = isClean ? after.match(/^(\s+it)(?=$|[.!?,;:\n])/i) : null;
      const rep = isClean ? '' : applyMatchCase(mGod[1].trim(), /f[u*v@0y#]*c?k/i.test(mGod[1]) ? 'freaking darn' : 'darn');
      return { startIndex: startIndex - mGod[1].length, endIndex: endIndex + (mIt ? mIt[1].length : 0), replacement: rep };
    }
  }
  if ((c0 === 'f' || c0 === 'p') && after.length >= 4 && (after[1] === 'o' || after[1] === 'O')) {
    if (_F_BARE_RE.test(compact) || /^p[i1!*]ss$/.test(compact)) {
      const mOff = after.match(/^(\s+off)(?=$|[^\p{L}\p{N}])/iu);
      if (mOff) {
        const isMidClause = atWordB(before.match(/\b(?:will|would|could|should|can|to|'ll|happily|gladly|just|they|he|she|we|i|you)\s+$/i)) || /^\s+off\s+(?:back|to|from)\b/i.test(after);
        if (isMidClause) return { startIndex, endIndex: endIndex + mOff[1].length, replacement: applyMatchCase(word, 'take off') };
        if (!isClean) return { startIndex, endIndex: endIndex + mOff[1].length, replacement: applyMatchCase(word, 'get lost') };
      }
    } else if (_F_ED_RE.test(compact)) {
      const mOver = after.match(/^(\s+over)(?=$|[^\p{L}\p{N}])/iu);
      if (mOver) return { startIndex, endIndex: endIndex + mOver[1].length, replacement: applyMatchCase(word, 'cheated') };
    }
  }
  if ((c0 === 'b' || c0 === 's') && after.length >= 5 && (after[1] === 'g' || after[1] === 'G') && /^(?:b[o0]k|s[iı1!*]+k[iı]m)$/.test(compact)) {
    const mGibi = after.match(/^(\s+gibi)(?=$|[^\p{L}\p{N}])/iu);
    if (mGibi) return { startIndex, endIndex: endIndex + mGibi[1].length, replacement: applyMatchCase(word, 'berbat', true) };
  }

  // DE Scheiß<Nomen> / Scheiß-<Nomen> / Scheiß auf / Scheiß drauf / Ohne Scheiß / Schwuchtelfreund
  if (c0 === 's' && compact[1] === 'c') {
    if (/^schwuchtel\p{L}{3,}$/u.test(compact)) {
      const tail = word.slice(10);
      const capTail = tail[0].toUpperCase() + tail.slice(1);
      return { startIndex, endIndex, replacement: isClean ? capTail : ('Blödmann-' + capTail) };
    }
    if (/^sch[e3][i1!](?:[ßβ]|[s$]{2,})$/.test(compact)) {
      const mOhne = before.match(/(\bohne\s+)$/i);
      if (atWordB(mOhne)) {
        return { startIndex: startIndex - mOhne[1].length, endIndex, replacement: applyMatchCase(mOhne[1].trim(), 'ehrlich') };
      }
      const mAuf = after.match(/^(\s+auf)(?=$|[^\p{L}\p{N}])/iu);
      if (mAuf) {
        return { startIndex, endIndex: endIndex + mAuf[1].length, replacement: applyMatchCase(word, 'vergiss') };
      }
      const mDrauf = after.match(/^(\s+drauf)(?=$|[.!?,;:\n"”])/iu);
      if (mDrauf) {
        const quoted = /["“„]$/.test(before) && /^["”"]/.test(after.slice(mDrauf[1].length));
        return { startIndex, endIndex: endIndex + mDrauf[1].length, replacement: (isClean && !quoted) ? '' : applyMatchCase(word, 'egal') };
      }
      const mHypDrauf = after.match(/^(-drauf)(?=-|\b)/i);
      if (mHypDrauf) {
        return { startIndex, endIndex: endIndex + mHypDrauf[1].length, replacement: applyMatchCase(word, 'Egal') };
      }
      const mHypNoun = after.match(/^-(?=[A-ZÄÖÜ]\p{L}{2,})/u);
      if (mHypNoun) {
        const rep = isClean ? '' : (deScheissAdj(before) + ' ');
        return { startIndex, endIndex: endIndex + 1, replacement: rep };
      }
    } else if (/^sch[e3][i1!](?:[ßβ]|[s$]{2,})\p{L}{3,}$/u.test(compact)) {
      const tailMatch = word.match(/^sch[e3][i1!](?:[ßβ]+|[s$]{2,})(.+)$/iu);
      const tail = tailMatch ? tailMatch[1] : '';
      if (tail.length >= 3 && !/^(?:e|en|er|es|t|te|ten|egal|dreck|kerl|haufen|haus|loch|laden)$/i.test(tail)) {
        const capTail = tail[0].toUpperCase() + tail.slice(1);
        const rep = isClean ? capTail : (deScheissAdj(before) + ' ' + capTail);
        return { startIndex, endIndex, replacement: rep };
      }
    }
  }

  // TR multi-word idioms (siktir et/ol/oradan/gidin, ha siktir, hay sikeyim, sikimde mi, sikine tak-)
  if (c0 === 's' && /^s[iı1!*]+k/.test(compact)) {
    if (/^s[iı1!*]*kt[iı1!*]*r(?:in|ın)?$/.test(compact)) {
      const mEt = after.match(/^(\s+e(?:t|din|d[a-zçğıöşü]*))(?=$|[^\p{L}\p{N}])/iu);
      if (mEt) {
        const suf = mEt[1].trim().slice(1).toLowerCase();
        const ver = suf === 't' ? 'ver' : ('ver' + suf.replace(/^d/, ''));
        return { startIndex, endIndex: endIndex + mEt[1].length, replacement: applyMatchCase(word, 'boş ' + ver, true) };
      }
      const mOl = after.match(/^(\s+ol(?:up)?)(?=\s+git|$|[.!?,;:\n])/iu);
      if (mOl) {
        const olWord = mOl[1].trim().toLowerCase();
        const hasGit = /^\s+ol(?:up)?\s+git/iu.test(after);
        if (isClean && hasGit) return { startIndex, endIndex: endIndex + mOl[1].length, replacement: '' };
        const rep = olWord === 'olup' ? 'defolup' : (isClean ? 'git' : 'defol');
        return { startIndex, endIndex: endIndex + mOl[1].length, replacement: applyMatchCase(word, rep, true) };
      }
      const mOradan = after.match(/^(\s+oradan)(?=$|[.!?,;:\n])/iu);
      if (mOradan) {
        return { startIndex, endIndex: endIndex + mOradan[1].length, replacement: isClean ? '' : applyMatchCase(word, 'hadi oradan', true) };
      }
      if (/in$/.test(compact) && /^\s+gid/iu.test(after)) {
        return { startIndex, endIndex, replacement: isClean ? '' : applyMatchCase(word, 'defolun', true) };
      }
      const mHa = before.match(/(?:^|[.!?,;\n]\s*|-\s*)(ha\s+)$/iu);
      if (mHa && (beforeStart === 0 || mHa.index > 0 || /^[.!?,;\n-]/.test(mHa[0]))) {
        return { startIndex: startIndex - mHa[1].length, endIndex, replacement: isClean ? '' : applyMatchCase(mHa[1].trim(), 'yok artık', true) };
      }
    } else if (/^s[iı1!*]+key[iı]m$/.test(compact)) {
      const mHay = before.match(/(?:^|[.!?,;\n]\s*|-\s*)(hay\s+)$/iu);
      if (mHay && (beforeStart === 0 || mHay.index > 0 || /^[.!?,;\n-]/.test(mHay[0]))) {
        return { startIndex: startIndex - mHay[1].length, endIndex, replacement: isClean ? '' : applyMatchCase(mHay[1].trim(), 'olmaz olsun', true) };
      }
    } else if (/^s[iı1!*]+k[iı]mde$/.test(compact)) {
      const mMi = after.match(/^(\s+mi)(?=$|[.!?,;:\n])/iu);
      if (mMi) return { startIndex, endIndex: endIndex + mMi[1].length, replacement: applyMatchCase(word, 'umurumda mı', true) };
    } else if (/^s[iı1!*]+k[iı]ne$/.test(compact)) {
      const mTak = after.match(/^(\s+tak(maz|ma|m[ıi]yor|mad[ıi]|ar))(?=$|[^\p{L}\p{N}])/iu);
      if (mTak) {
        const tail = mTak[2].toLowerCase().replace(/^m[ıi]yor/, 'mıyor').replace(/^mad[ıi]/, 'madı');
        return { startIndex, endIndex: endIndex + mTak[1].length, replacement: applyMatchCase(word, 'umursa' + tail, true) };
      }
    } else if (/^s[iı1!*]+k[iı]m$/.test(compact) && isClean && /(?:^|[^\p{L}])ne\s+$/iu.test(before) && /^\s+\p{L}/u.test(after)) {
      return { startIndex, endIndex, replacement: '' };
    }
  }

  // O(1) bucketed data-driven EN idiom lookup (fast-bail for f-word when none of its cue chars match)
  const bucketKey = (c0 === 'p' && compact[1] === 'h') ? 'f' : c0;
  const bucket = _EN_IDIOM_BUCKETS[bucketKey];
  if (!bucket) return null;
  if (bucketKey === 'f') {
    const lastB = before.length > 0 ? before[before.length - 1] : '';
    const lastB2 = before.length > 1 ? before[before.length - 2] : '';
    const nextA0 = after.length > 0 ? after[0] : '';
    const nextA1 = after.length > 1 ? after[1] : '';
    if (lastB2 !== 'e' && lastB2 !== 'E' && lastB2 !== 's' && lastB2 !== 'S' && lastB2 !== 'k' && lastB2 !== 'K' && lastB2 !== 'y' && lastB2 !== 'Y' && nextA0 !== '-' && nextA1 !== 'a' && nextA1 !== 'A' && lastB !== '\t') {
      return null;
    }
  }

  for (let i = 0; i < bucket.length; i++) {
    const r = bucket[i];
    if (!r.w.test(compact)) continue;
    let mPre = null;
    if (r.pre) {
      mPre = before.match(r.pre);
      if (!mPre || (mPre.index === 0 && beforeStart > 0 && /[\p{L}\p{N}_]/u.test(fullText[beforeStart - 1]))) continue;
    }
    let mPost = null;
    if (r.post) {
      mPost = after.match(r.post);
      if (!mPost) continue;
    }
    if (isClean && r.clnWhThe) {
      const mWh = before.match(/(?:\b(?:what|who|where|when|why|how)(?:ever)?)(\s+)(the\s+)$/i);
      if (atWordB(mWh)) {
        const drop = mWh[2].length + (/^'[a-z]+/i.test(after) ? mWh[1].length : 0);
        return { startIndex: startIndex - drop, endIndex, replacement: '' };
      }
      continue;
    }
    let s = startIndex;
    let e = endIndex;
    if (r.extPost && mPost && mPost[1]) e += mPost[1].length;
    const shouldExtPre = r.extPre && (isClean || r.extPreSub);
    let caseSeed = word;
    if (shouldExtPre) {
      const mExt = before.match(r.extPre);
      if (mExt && mExt[1]) {
        s -= mExt[1].length;
        if (r.capFromPre || r.extPreSub) caseSeed = mExt[1].trim();
      }
    }
    let repWord = isClean ? r.cln : r.sub;
    if (r.pluralPost && mPost && mPost[1] && /s$/i.test(mPost[1])) repWord += 's';
    return { startIndex: s, endIndex: e, replacement: repWord ? applyMatchCase(caseSeed, repWord) : '' };
  }

  return null;
}

/** Resolves substitute op with unified idioms, EN copula/article agreement, and TR possessive cleanup. */
function resolveSubstituteOp(fullText, startIndex, endIndex, word, context = null, skipIdioms = false) {
  const lower = normalizeForSubLookup(word);
  const compact = lower.replace(/ /g, '');
  const hasStr = typeof fullText === 'string';
  const beforeStart = (hasStr && startIndex > 0) ? Math.max(0, startIndex - 96) : 0;
  const before = (hasStr && startIndex > 0) ? fullText.slice(beforeStart, startIndex) : '';
  const after = (hasStr && endIndex < fullText.length) ? fullText.slice(endIndex, Math.min(fullText.length, endIndex + 96)) : '';
  const atWordB = (m) => m && (beforeStart === 0 || m.index > 0 || !/[\p{L}\p{N}_]/u.test(fullText[beforeStart - 1]));

  // 1. Unified multi-word & frozen idioms
  if (!skipIdioms) {
    const idiomOp = resolveIdiomOp(fullText, startIndex, endIndex, word, compact, false);
    if (idiomOp) return idiomOp;
  }

  // 2. EN copula + "an ass / an asshole" -> "terrible" (e.g. "You are an ASS." -> "You are terrible.")
  if (/^(?:[a4][s$*]{2,}|[a4]rse|[a4@][s$*]{2,}h[o0*]le|(?:butt|bum)h[o0*]le|a-?h[o0*]le|a\*+s?hole)$/.test(compact)) {
    const mCop = before.match(/(?:\b(?:you\s+are|you're|he\s+is|he's|she\s+is|she's|they\s+are|they're|we\s+are|we're|i\s+am|i'm)\s+)(an?\s+)$/i);
    if (atWordB(mCop) && /^(?:$|[.!?,;:\n]|\s+(?:for|to|about|because|when|if|and|or|but)\b)/i.test(after)) {
      return {
        startIndex: startIndex - mCop[1].length,
        endIndex,
        replacement: 'terrible'
      };
    }
  }

  let s = startIndex;
  let e = endIndex;
  let rep = substituteMatchedString(word, fullText, startIndex, endIndex, context);

  // 3. TR possessive cleanup around standalone "olacak iş değil" exclamations
  if (rep && rep.toLowerCase() === 'olacak iş değil') {
    const mTrPre = before.match(/(?:^|[.!?,;\n]\s*)((?:bunun|senin|onun)\s+)$/i);
    if (mTrPre && (beforeStart === 0 || mTrPre.index > 0 || /^[.!?,;\n]/.test(mTrPre[0]))) {
      const leadOrig = mTrPre[1];
      s -= leadOrig.length;
      if (leadOrig[0] === leadOrig[0].toUpperCase() && leadOrig[0] !== leadOrig[0].toLowerCase()) {
        rep = 'Olacak iş değil';
      }
    }
    const mTrPost = after.match(/^(\s+(?:senin|onun|bunun))(?=$|[.!?,;:\n]|\s+)/i);
    if (mTrPost) {
      e += mTrPost[1].length;
    }
  }

  // 4. EN automatic `an` <-> `a` article agreement when substitution changes initial vowel/consonant
  if (rep) {
    const mAn = before.match(/(?:^|[^\p{L}])(an)(\s+)$/iu);
    if (mAn && /^[bcdfghjklmnpqrstvwxyz]/i.test(rep) && (beforeStart === 0 || mAn.index > 0 || !/\p{L}/u.test(fullText[beforeStart - 1]))) {
      const art = mAn[1];
      const fixedArt = art === 'AN' ? 'A' : (art[0] === 'A' ? 'A' : 'a');
      s -= (art.length + mAn[2].length);
      rep = fixedArt + mAn[2] + rep;
    } else {
      const mA = before.match(/(?:^|[^\p{L}])(a)(\s+)$/iu);
      if (mA && /^[aeiou]/i.test(rep) && (beforeStart === 0 || mA.index > 0 || !/\p{L}/u.test(fullText[beforeStart - 1]))) {
        const art = mA[1];
        const fixedArt = art === 'A' ? 'An' : 'an';
        s -= (art.length + mA[2].length);
        rep = fixedArt + mA[2] + rep;
      }
    }
  }

  return { startIndex: s, endIndex: e, replacement: rep };
}

function isGerundFucking(before, after) {
  if (/^\s+(?:for|with|around|up|off|it|him|her|them|me|you|us|and|or|but|when|while|if|real\s+good|so\s+good|too\s+much)\b/i.test(after)) {
    return true;
  }
  // Transitive "you fucking your girlfriend" or "was fucking in the '60s"
  if (/\b(?:i|you|we|they|he|she|was|were|is|are|am|'s|'re|'m|been)\s+$/i.test(before) &&
      /^\s+(?:(?:my|your|his|her|their|our)\s+\p{L}|(?:in|on|at|during)\b)/iu.test(after)) {
    return true;
  }
  // Clause-final / punctuated gerund ONLY when preceded by verbal/prepositional trigger (so standalone "Fucking..." stays exclamation)
  if (/^(?:$|[.!?,;:\n])/.test(after)) {
    return /\b(?:stop|keep\s+on|kept\s+on|was|wasn't|were|weren't|is|isn't|are|aren't|ain't|am|'s|'re|'m|been|about|of|for|without|like|love|hate|enjoy|start|started|done|finished|still|always|never|just|not|no|more|be)\s+$/i.test(before);
  }
  if (/\b(?:stop|keep\s+on|kept\s+on|more|done|finished|without)\s+$/i.test(before) && !/^\s+[a-z]+\s+(?:is|are|was|were)\b/i.test(after)) {
    return true;
  }
  return false;
}

const _EN_CLEAN_VERB_BEFORE_RE = /\b(?:i|you|we|they|he|she|to|can|can't|cannot|could|couldn't|will|won't|would|wouldn't|should|shouldn't|must|may|might|do|don't|does|doesn't|did|didn't|gonna|gotta|wanna|not|never|always|just|still|even|only|and|or|then|go|let's|lets)\s+$/i;
const _EN_DIRECT_OBJ_AFTER_RE = /^\s+(?:her|him|them|me|you|y'all|us|it|(?:my|your|his|her|their|our|the|an?|this|that|these|those)\s+\p{L}+|strangers|people|guys|girls|men|women)\b/iu;
const _EN_NP_INTRO_RE = /(?:(?:^|[^\p{L}])(?:is|are|am|was|were|be|being|been|not|ain't|an?|the|my|your|his|her|their|our|this|that|these|those|some|any|no|every|each|other|another|such|multiple|many|several|few|more|most|total|complete|only|like|love|hate|want|need|as|for|of|with|about|from|into|onto|buy|buying|bought|steal|stealing|stole|swipe|swiping|swiped|mean|means|meant|earn|earning|earned|sell|selling|sold|show|showing|showed|throw|throwing|threw|pay|paying|paid|tell|telling|told|give|gives|giving|gave|got|have|has|had|quit|stop|starts?|started|keep|keeps|kept)|'(?:s|re|m))\s+(?:(?:[\p{L}\p{N}'-]+(?:,\s*|\s+)){0,4})$/iu;

/** Returns true if removing [startIndex, endIndex] would leave a broken fragment requiring substitute fallback. */
function needsSubstituteInCleanMode(fullText, startIndex, endIndex, word) {
  if (!fullText || !word) return false;
  const lower = normalizeForSubLookup(word);
  const compact = lower.replace(/ /g, '');
  if (/^\[\s*_+\s*\]$/.test(word.trim())) return false;
  if (/^(?:a4?|4)m+k+$|^(?:a4?|4)q+$|^skm$/.test(compact)) return false;

  const beforeStart = Math.max(0, startIndex - 96);
  const afterEnd = Math.min(fullText.length, endIndex + 96);
  const before = fullText.slice(beforeStart, startIndex);
  const after = fullText.slice(endIndex, afterEnd);

  // Correlative comparative "the more <profanity> <pronoun>" allows standalone "the more" in Clean mode
  if (/\bthe\s+more\s+$/i.test(before) && /^\s+(?:you|we|they|i|he|she)\b/i.test(after)) {
    return false;
  }

  // Hyphenated prefix "no-bullshit" or "ass-to-ass" -> keep substitute instead of dangling fragment
  if (/\b(?:no|to)-$/i.test(before)) {
    return true;
  }

  // Always preserve grammatical/compound/inflected terms that cannot drop cleanly
  if (/^(?:(?:f[i1!*]ck|[a4ä]rsch(?:loch)?)frei(?:e|en|er|es|em)?|d[i1!*]ckless|c[o0*]cked|cum|sh[i1!*y]+tsburgh|blowjob[s]?|dildo(?:e?s)?|boner[s]?|testicle[s]?|arschtreten|schwanz(?:es)?)$/.test(compact)) {
    return true;
  }
  if (_SHIT_BARE_RE.test(compact) && /\b(?:start(?:s|ed|ing)?|go(?:es|ing)?|try(?:ing|s)?|tried|want(?:s|ed)?|need(?:s|ed)?|about|have|has|had)\s+to\s+$|\b(?:gonna|gotta|wanna)\s+$/i.test(before)) {
    return true;
  }

  // Removable intensifiers stay pure removal (except gerund/verb "fucking" and comparative/superlative predicates)
  if (/^(?:(?:m[o0]th[e3]r)?(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)(?:ing|in'?)|sh[i1!*y]+tty|bullsh[i1!*y]+t|sch[e3][i1!](?:[ßβ]|[s$]{2,})|verf[i1!*]ckt(?:en|er|es|em|e)?|abgefuckt(?:en|er|es|em|e)?|bek[a@4]ckt(?:en|er|es|em|e)?|g[o0]dd[a@4]mn?|d[a@4]mn(?:ed)?|kodumun|koy?du(?:[ğg]?u)?mun|s[iı1!*]+kt[iı][ğg][iı]m[iı]n|am[ıi]nakoy?du[ğg]um(?:un)?|b[o0]ktan)$/.test(compact)) {
    if (/^(?:f|ph)/.test(compact) && /ing$|in'?$/.test(compact) && isGerundFucking(before, after)) {
      return true;
    }
    if (/^b[o0]ktan$/.test(compact) && /(?:^|[^\p{L}])(?:en|çok|daha|ne)\s+$/iu.test(before)) {
      return true;
    }
    if (/^(?:verf[i1!*]ckt|abgefuckt|bek[a@4]ckt)/.test(compact) && /(?:^|[^\p{L}])(?:viel|total|komplett|sehr|zu|so)\s+$/iu.test(before) && /^\s+(?:als|ist|bin|bist|sind|war|[.!?,;:\n]|$)/iu.test(after)) {
      return true;
    }
    if (/^sch[e3][i1!](?:[ßβ]|[s$]{2,})$/.test(compact) && /(?:^|[^\p{L}])(?:meinen|deinen|seinen|ihren|unseren|diesen|keinen|einen|den)\s+$/iu.test(before)) {
      return true;
    }
    if (/^\s+\p{L}/u.test(after) && !/^\s+(?:up|around|with|off|it|als|bir|gibi)\b/iu.test(after)) {
      return false;
    }
  }

  // Standalone exclamations stay pure removal (tam bir only for severe noun curses pruned by expandRemovalSpan)
  const allowTamBirDrop = /^(?:orospu|pi[çc]|d[öo]lisraf|g[öo]tveren|[sş]erefsiz)/.test(compact);
  const isWholeSentence = beforeStart === 0 && afterEnd === fullText.length &&
    (allowTamBirDrop
      ? /^(?:[\s"'(\[]*(?:oh|holy(?:\s+f[u*v@0y#]*c?k(?:ing|in'?))?|ach\s+du|seni\s+gidi|tam\s+bir)\s+)?$/i.test(before)
      : /^(?:[\s"'(\[]*(?:oh|holy(?:\s+f[u*v@0y#]*c?k(?:ing|in'?))?|ach\s+du|seni\s+gidi)\s+)?$/i.test(before)) &&
    /^(?:\s+(?:you|y'all|her|him|it|that|this|them|me|off|up|dich|euch|ihn|sie|git|buradan|ya|be|lan))?[\s.!?,;:"')\]]*$/i.test(after);
  if (isWholeSentence) return false;

  // Quoted dialogue -> Substitute (includes y'all)
  if (/(?:["“'„])\s*$/.test(before) && /^(?:\s+(?:you|y'all|her|him|it|that|off|dich|euch))?[\s.!?,;:]*(?:["”'“])/.test(after)) {
    return true;
  }

  const atWordB = (m) => m && (beforeStart === 0 || m.index > 0 || !/[\p{L}\p{N}_]/u.test(fullText[beforeStart - 1]));
  const atNonL = (m) => m && (beforeStart === 0 || m.index > 0 || !/\p{L}/u.test(fullText[beforeStart - 1]));

  // EN required verbs & gerunds ("You can't fuck them", "Fuck them real good", "give a fuck", "being dicked", "starts bitching", "not bullshitting", "jerking off")
  if (/^(?:butt)?(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)$|^f\*{2,}$/.test(compact)) {
    if (atWordB(before.match(/\bgive[s]?\s+a\s+$|\bgave\s+a\s+$/i))) {
      return true;
    }
    if (atWordB(before.match(_EN_CLEAN_VERB_BEFORE_RE)) && (/^\s+\p{L}/u.test(after) || /^(?:$|[.!?,;:\n])/.test(after))) {
      return true;
    }
    if (/^(?:[\s"'(]*|<i>\s*)$/i.test(before) && /^\s+(?:them|her|him)\s+(?:real\s+|so\s+|very\s+)?(?:good|well|hard|right|often|slow|fast|better|different)\b/i.test(after)) {
      return true;
    }
    if (atWordB(before.match(/\b(?:says|said|say|saying|yelled|shouted|screamed|whispered|replied|answered)\s+$/i))) {
      return true;
    }
    // Speaker-turn "Fuck Deborah." / "Fuck that shit." or coordinated "Fuck him or her"
    if (/^\s+(?:him|her|them)\s+or\s+(?:him|her|them)\b/i.test(after)) return true;
    if (/(?:^|\n)-\s+$/.test(before) && (/^\s+[A-Z][\p{L}]+/u.test(after) || /^\s+(?:that|this)\s+sh[i1!*y]+t\b/i.test(after))) return true;
  }
  if (/^(?:butt)?(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)ed$|^f\*{2,}ed$|^d[i1!*]cked$|^p[i1!*]ssed$|^bullsh[i1!*y]+tt?ing$|^(?:jack|jerk)ing\s*off$/.test(compact)) {
    return true;
  }
  if (/^d[i1!*]ck$/.test(compact) && atWordB(before.match(/\b(?:gonna|to|will|won't|would|can|can't|don't|didn't)\s+$/i))) {
    return true;
  }
  if (/^b[i1!*]*(?:t|[ao]t?)?c?hing$/.test(compact) && atWordB(before.match(/\b(?:starts?|started|keep|keeps|kept|stop|stopped|quit|always|just|is|are|was|were)\s+$/i))) {
    return true;
  }

  // EN sentence-initial subject "Shit can always go south."
  if (_SHIT_BARE_RE.test(compact) && /(?:^|[.!?\n]\s*)$/.test(before) && /^\s+(?:can|could|will|would|might|may|should|must|happens?|gets?|goes?|went|is|was)\b/i.test(after)) {
    return true;
  }

  // Sentence-final sarcastic comma-vocative compound insult (e.g. "Very funny, fuck face.") -> keep mild punchline in Clean mode
  if (/^(?:(?:f|ph)[u*v@0y#]*c?k(?:face|head|wit|tard)|dipshit|dumbass)s?$/.test(compact) &&
      /,\s+$/.test(before) &&
      !/\b(?:fuck|shit|piss|damn|bitch)\b/i.test(before.slice(-24)) &&
      /^[.!?](?:\s|$)/.test(after)) {
    return true;
  }

  // EN unified head-noun / predicate slot check (determiner/quantifier/possessive/preposition/copula/trans-verb + 0..4 modifiers)
  if (!/^(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)$|^f\*{2,}$/.test(compact) &&
      !/^(?:g[o0]d)?d[a@4*]m/.test(compact) &&
      !(/^p[i1!*]ss$/.test(compact) && /^\s+off\b/i.test(after))) {
    const mNp = before.match(_EN_NP_INTRO_RE);
    if (atNonL(mNp)) {
      // Allow dropping appositive slur before proper name ("that crazy nigga Darnell") or standalone "bullshit!" / "Oh, shit" / "what the..."
      const isAppositiveBeforeProper = /^(?:n[i1!*]gg|f[a@4]g)/.test(compact) && /^\s+[A-Z]/.test(after);
      const isRemovableAdjNoun = /^(?:dumbass|jackass|smartass|asshole|motherfucker)$/.test(compact) && /\b(?:the|a|an)\s+$/i.test(before) && /^\s+[a-z]{3,}\b/.test(after) && !/^\s+(?:is|are|was|were|would|will|can|could|should|to|in|at|on|for|out|up|down|away|back|over|and|or|but|who|that|behind|off)\b/i.test(after);
      const isCommaVocative = /(?:,\s+|,\s+you\s+)$/i.test(before);
      const isStandaloneFuckThat = _SHIT_BARE_RE.test(compact) && /(?:^|[.!?\n]\s*)fuck\s+(?:that|this)\s+$/i.test(before);
      const isSonOfBitchExcl = /^sons?\s+of\s+/i.test(lower) && /^(?:$|[.!?\n])/.test(after);
      if (!isAppositiveBeforeProper && !isRemovableAdjNoun && !isCommaVocative && !isStandaloneFuckThat && !isSonOfBitchExcl) {
        return true;
      }
    }
  }

  // EN short direct "You asshole." / "You big chrome cock-gobbler!" / "He pissed..." / "WTF ..."
  const mYou = before.match(/(?:^|[.!?\n]\s*)you\s+$/i);
  if (mYou && (beforeStart === 0 || mYou.index > 0 || /^[.!?\n]/.test(mYou[0])) && /^(?:$|[.,;:\n])/.test(after)) {
    return true;
  }
  const mYouMod = before.match(/(?:^|[.!?\n]\s*|-\s*)you\s+(?!(?:f[u*v@0y#]*c?k(?:ing|in'?)|motherfuck(?:ing|in'?)|cocksucking|goddamn|damn)\s+$)(?:[\p{L}\p{N}'-]+\s+){1,4}$/iu);
  if (mYouMod && (beforeStart === 0 || mYouMod.index > 0 || /^[.!?\n-]/.test(mYouMod[0]))) {
    return true;
  }
  if (atWordB(before.match(/\b(?:he|she|they|we|i)\s+$/i)) && /^p[i1!*]ssed\b/i.test(compact)) {
    return true;
  }
  if (/^(?:w[._-]?t[._-]?f|s[._-]?t[._-]?f[._-]?u)$/.test(compact) && /\p{L}/u.test(after)) {
    return true;
  }

  // DE required grammatical slots (prepositions, determiners, possessives, verbs, predicate adjectives)
  const isDeVocDu = /(?:^|[^\p{L}])du\s+(?:stück\s+)?$/iu.test(before) && /^(?:hurensohn|hundesohn|arsch(?:loch)?|w[i1!*]chser|spast|pisser|vollidiot|mistst[üu]ck|fotze|schlampe|drecks(?:kerl|ack|au)|schlappschwanz|schwanzlutscher|schwuchtel|sch[e3][i1!](?:[ßβ]|[s$]{2,})e?)/.test(compact) && /^(?:$|[.!?,;:\n])/.test(after);
  if (!isDeVocDu) {
    if (atNonL(before.match(/(?:^|[^\p{L}])(?:ein|eine|einen|einem|einer|der|die|das|den|dem|des|ist|sind|war|wird|diese|dieser|dieses|diesen|diesem|keine|keinen|kein|mein|meine|meinen|meinem|dein|deine|deinen|deinem|sein|seine|seinen|ihr|ihre|ihren|unser|unsere|unseren|im|am|zum|vom|beim|nach|für|auf|mit|ohne|vor|aus|über|unter|gegen|bei|von|kleines|riesiges|riesiger|echtes|echter|blöder|blöde|blödes|verdammtes|verdammten|totale|total|komplett|verdammte|echte|widerliche|alles|nur|mal|mir|zu|viel|etwas|was|hab|habe|hast|hat|hatte|wollten|wollen|will|soll|könntet|kann|mich|dich|sich|sie|ihn|wir|ich|ob|und|oder|zwar|fetter|sadistischer|größeres|schwerer|mieser|überall|geld|sieht)\s+(?:[\p{L}-]+\s+)?$/iu))) {
      return true;
    }
    if (/^(?:ver[a@4]rsch|(?:ab|fertig|flach|rum|voll|ein)?w[i1!*]chs(?:t|te|ten|e|en)|(?:ver|be|ge)?k[a@4]ck(?:en|t)?|sch[e3][i1!](?:[ßβ]|[s$]{2,})(?:en|t)|f[i1!*]ck(?:en|e|t))$/.test(compact) && !/^\s+(?:dich|euch)\b/i.test(after)) {
      return true;
    }
  }

  // TR required grammatical slots (determiners, quantifiers, post-predicates, inflected verbs/nouns; excludes sentence-final filler "amına koyayım")
  const isTrFillerAk = /^[a4â@]?m+(?:ın(?:a|ıza)|ina)\s*koy(?:ay[ıi]m|[ıi]m)$/.test(lower) &&
    !/(?:bunun|senin|onun|şunun|işin|adamın|herifin|n[ıiuü]n|l[ae]r[ıi]n|['’][ıiuü]n)\s+$/iu.test(before) &&
    (/^(?:$|[.!?,;:\n])/.test(after) || /(?:^|[.!?\n]\s*|-+\s*)$/.test(before));
  if (!isTrFillerAk) {
    if (/^\s+(?:gibi|falan|m[ıiuü]|m[ıiuü]s[ıiuü]n|yapma|yapt[ıi]|etme|olma|olmu[şs]|oluyor|oldu|olacak|görünüyor|kalmazsa|kalmam[ıi][şs]|kald[ıi]|sat[ıi]yor|satabilir|be[ğg]enmedi|sanan|vard[ıi]r|birlikte|tan[ıi][şs]t[ıi][ğg]|de[ğg]il|ye(?:di|dik|dim|din)|[çc][ıi]kar|pe[şs]inde|yiyorsa|kald[ıi]r|ge[çc][a-zçğıöşü]*|a[ğg][ıi]zl[ıi]|sar[a-zçğıöşü]*|yara[a-zçğıöşü]*|bu\s+yapt[ıi][ğg][ıi]n|grubu|herif|pantolon|bahse)/iu.test(after)) {
      return true;
    }
    if (atNonL(before.match(/(?:^|[^\p{L}])(?:en|bu|şu|o|bir|hiçbir|her|iki|üç|dört|beş|çok|daha|ne|tam\s+bir|tamamen|biraz|senin|benim|onun|bizim|sizin|onların|ve|ya\s+da|veya|siz|ilk|köyün|şişko|çeviren|neredeyse)\s+$/iu))) {
      const isDroppableBeforeNoun = /^(?:s[iı1!*]+k[iı]k|yav[şs]ak|aptal|salak|boktan)$/.test(compact) && /^\s+\p{L}/u.test(after) && !/(?:^|[^\p{L}])(?:en|çok|daha|bir|hiçbir|her|iki|üç)\s+$/iu.test(before);
      const isStandaloneTrCurse = /^s[iı1!*]*kt[iı1!*]*r|^has+[iı1!*]*kt|(?:ecda[dt]|ana(?:n|m)|bac[ıi]|a[ğg]z[ıi]na\s+s[ıi1!*]+[çc])/.test(lower);
      if (!isDroppableBeforeNoun && !isStandaloneTrCurse) return true;
    }
    if (/^(?:g[öo0*]t|p[uü][sş]tluk|[sş]erefsizlik|orospuluk|yav[şs]akl[ıi]k|pi[çc]lik|salakl[ıi]k|aptall[ıi][kğ]|gerizekal[ıi]l[ıi]k|[a4]+m+(?:[ıi]n[aı]?)?k[o0](?:y|du)|s[ıi1!*]+[çc](?:t[ıiuü]|acak|m[ıi][sş]|ıyor|ar|ay[ıi]m|ma[kys]?)?|s[iı1!*]+k(?:ecek|ti|er|iyor|mi[şs]|me|il|i[sş]|ip|ince|i|im|in)|b[o0]ka|s[a@4]ks[o0]+(?:cu|y[au]|yu|da|dan)?|otuzbir|dal\s*y[a@4]r)/.test(compact) && !/^s[iı1!*]*kt[iı1!*]*r/.test(compact)) {
      return true;
    }
  }

  return false;
}

function resolveCleanModeOp(fullText, startIndex, endIndex, word, context = null) {
  const lower = normalizeForSubLookup(word);
  const compact = lower.replace(/ /g, '');

  // 1. Check unified multi-word & frozen idioms first
  const idiomOp = resolveIdiomOp(fullText, startIndex, endIndex, word, compact, true);
  if (idiomOp) return idiomOp;

  if (needsSubstituteInCleanMode(fullText, startIndex, endIndex, word)) {
    const beforeStart = (typeof fullText === 'string' && startIndex > 0) ? Math.max(0, startIndex - 96) : 0;
    const before = (typeof fullText === 'string' && startIndex > 0) ? fullText.slice(beforeStart, startIndex) : '';
    const after = (typeof fullText === 'string' && endIndex < fullText.length) ? fullText.slice(endIndex, Math.min(fullText.length, endIndex + 96)) : '';
    const atWordB = (m) => m && (beforeStart === 0 || m.index > 0 || !/[\p{L}\p{N}_]/u.test(fullText[beforeStart - 1]));

    // Copula + "a/an" + optional intensifier + predicate adjective + profane head noun -> bare predicate adjective ("He's a fucking dumb shit" -> "He's dumb")
    if (/^(?:sh[i1!*y]+t|asshole|bitch|bastard|cunt|prick|dick|fucker|motherfucker|cocksucker|scumbag|douchebag)$/.test(compact)) {
      const mAdj = before.match(/(?:\b(?:is|are|am|was|were)|'(?:s|re|m))\s+(an?\s+(?:(?:f[u*v@0y#]*c?k(?:ing|in)|goddamn|damn)\s+)?)(dumb|stupid|crazy|lazy|selfish|arrogant|miserable|evil|terrible|horrible|awful|mean|rude|ugly|pathetic|worthless|useless|idiotic|foolish)(\s+)$/i);
      if (mAdj && (beforeStart === 0 || mAdj.index > 0 || !/[\p{L}\p{N}_]/u.test(fullText[beforeStart - 1]))) {
        const dropLen = mAdj[1].length + mAdj[2].length + mAdj[3].length;
        return { startIndex: startIndex - dropLen, endIndex, replacement: mAdj[2] };
      }
    }
    // Sentence-final sarcastic comma-vocative compound insult -> "stupid"
    if (/^(?:(?:f|ph)[u*v@0y#]*c?k(?:face|head|wit|tard)|dipshit|dumbass)s?$/.test(compact) &&
        /,\s+$/.test(before) &&
        !/\b(?:fuck|shit|piss|damn|bitch)\b/i.test(before.slice(-24)) &&
        /^[.!?](?:\s|$)/.test(after)) {
      return { startIndex, endIndex, replacement: applyMatchCase(word, 'stupid') };
    }
    // Colloquial negative polarity in Clean mode ("This don't mean shit" -> "anything", "it ain't shit" -> "anything")
    if (_SHIT_BARE_RE.test(compact) &&
        atWordB(before.match(/(?:\b(?:don't|doesn't|didn't|ain't|never)\s+(?:mean|got|have|know|do|say|see|hear|care|owe)|\bit\s+ain't)\s+$/i))) {
      return { startIndex, endIndex, replacement: applyMatchCase(word, 'anything') };
    }
    // Infinitive verb shit ("Starting to shit" -> "Starting to mess up")
    if (_SHIT_BARE_RE.test(compact) &&
        atWordB(before.match(/\b(?:start(?:s|ed|ing)?|go(?:es|ing)?|try(?:ing|s)?|tried|want(?:s|ed)?|need(?:s|ed)?|about|have|has|had)\s+to\s+$|\b(?:gonna|gotta|wanna)\s+$/i))) {
      return { startIndex, endIndex, replacement: applyMatchCase(word, 'mess up') };
    }
    // Speaker-turn "Fuck that shit." -> "Forget that", "Fuck Deborah." -> "Forget Deborah", coordinated "Fuck him or her" -> "Forget him or her"
    if (_F_BARE_RE.test(compact)) {
      const mThatShit = after.match(/^(\s+(?:that|this))(\s+sh[i1!*y]+t)(?=$|[.!?,;:\n])/i);
      if (/(?:^|\n)-\s+$/.test(before) && mThatShit) {
        return { startIndex, endIndex: endIndex + mThatShit[1].length + mThatShit[2].length, replacement: applyMatchCase(word, 'forget') + mThatShit[1] };
      }
      if (/^\s+(?:him|her|them)\s+or\s+(?:him|her|them)\b/i.test(after) || (/(?:^|\n)-\s+$/.test(before) && /^\s+[A-Z][\p{L}]+/u.test(after))) {
        return { startIndex, endIndex, replacement: applyMatchCase(word, 'forget') };
      }
    }
    // Unified object-aware verb/gerund "do" / "doing" / "doing it" / "did it" / "messed with"
    if (/^butt.*ed$/.test(compact)) {
      return { startIndex, endIndex, replacement: applyMatchCase(word, 'messed with') };
    }
    if (/^(?:butt)?(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)$|^f\*{2,}$/.test(compact) &&
        !/^\s+(?:(?:it|this|that|them|him|her|things|everything)\s+)?up\b|^\s+(?:around|with|off)\b/i.test(after)) {
      if (atWordB(before.match(_EN_CLEAN_VERB_BEFORE_RE)) || (/^(?:[\s"'(]*|<i>\s*)$/i.test(before) && /^\s+(?:them|her|him)\s+(?:real\s+|so\s+|very\s+)?(?:good|well|hard|right|often|slow|fast|better|different)\b/i.test(after))) {
        const hasObj = _EN_DIRECT_OBJ_AFTER_RE.test(after) || /^\s+\p{L}/u.test(after);
        return { startIndex, endIndex, replacement: applyMatchCase(word, hasObj ? 'do' : 'do it') };
      }
    }
    if (_F_ING_RE.test(compact) && /^\s+(?:up|around|with)\b/i.test(after)) {
      return { startIndex, endIndex, replacement: applyMatchCase(word, 'messing') };
    }
    if (_F_ING_RE.test(compact) && isGerundFucking(before, after)) {
      const hasObj = _EN_DIRECT_OBJ_AFTER_RE.test(after);
      return { startIndex, endIndex, replacement: applyMatchCase(word, hasObj ? 'doing' : 'doing it') };
    }
    if (_F_ED_RE.test(compact) && atWordB(before.match(/\b(?:i|you|we|they|he|she)\s+$/i)) && /^(?:$|[.!?,;:\n])/.test(after)) {
      return { startIndex, endIndex, replacement: applyMatchCase(word, 'did it') };
    }
    return resolveSubstituteOp(fullText, startIndex, endIndex, word, context, true);
  }
  const exp = expandRemovalSpan(fullText, startIndex, endIndex, word);
  return { startIndex: exp.startIndex, endIndex: exp.endIndex, replacement: '' };
}

/** Expands [startIndex, endIndex] in Clean/Remove mode to trim dangling pre/post context words. */
function expandRemovalSpan(fullText, startIndex, endIndex, word) {
  let s = startIndex;
  let e = endIndex;
  if (!fullText || !word) return { startIndex: s, endIndex: e };

  const lower = normalizeForSubLookup(word);
  const compact = lower.replace(/ /g, '');
  const beforeStart = Math.max(0, s - 96);
  const before = fullText.slice(beforeStart, s);
  const after = fullText.slice(e, Math.min(fullText.length, e + 96));
  const atSent = (m) => m && (beforeStart === 0 || m.index > 0 || /^[.!?,;\n]/.test(m[0]));
  const atWord = (m) => m && (beforeStart === 0 || m.index > 0 || /^[\s>}([ {"'—-]/.test(m[0]));

  // 1. Pre-word pruning
  if (_F_BARE_RE.test(compact) || _SHIT_BARE_RE.test(compact) || /^s\*it$|^sh\*t$/.test(word.toLowerCase())) {
    const mHoly = before.match(/(?:^|[\s([{"'—-])(holy\s+)$/i);
    if (atWord(mHoly)) {
      s -= mHoly[1].length;
    } else {
      const mOh = before.match(/(?:^|[.!?\n]\s*)(oh\s+)$/i);
      if (atSent(mOh) && /^(?:$|[.!?,;:\n])/.test(after)) s -= mOh[1].length;
    }
  }
  if (/^sh[i1!*]+t$/.test(compact) || /^s\*it$|^sh\*t$/.test(word.toLowerCase())) {
    const mPiece = before.match(/(?:^|[\s([{"'—-])((?:a\s+)?piece\s+of\s+)$/i);
    if (atWord(mPiece)) s -= mPiece[1].length;
  }
  if (
    /^(?:asshole|a-?hole|ass|arse|butthole|bumhole|bitch|cunt|dick|dickhead|cocksucker|bastard|slut|whore|prick|twat|pussy|douchebag|douche|wanker|motherfucker|fucker|fuckwit|fuckboy|fuccboi|fucktard|scumbag|shitbag|gobshite|cumbag|jackoff|jerkoff|dumbass|jackass)$/.test(compact) &&
    /^(?:$|[.!?,;:\n])/.test(after)
  ) {
    const mArt = before.match(/(?:^|[\s([{"'—-])((?:such\s+)?an?\s+)$/i);
    if (atWord(mArt)) {
      s -= mArt[1].length;
    } else {
      const mVocYou = before.match(/(?:,\s+)(you\s+)$/i);
      if (mVocYou) {
        s -= mVocYou[1].length;
      } else if (/^!/.test(after)) {
        const mSentYou = before.match(/(?:^|[.!?\n]\s*|-\s*)(you\s+(?:(?:f[u*v@0y#]*c?k(?:ing|in'?)|cocksucking|motherfucking)\s+)?)$/i);
        if (mSentYou && (beforeStart === 0 || mSentYou.index > 0 || /^[.!?\n-]/.test(mSentYou[0]))) {
          s -= mSentYou[1].length;
        }
      }
    }
  }
  if (/^sch[e3][i1!](?:[ßβ]|[s$]{2,})e?$/.test(compact)) {
    const mAchDu = before.match(/(?:^|[.!?\n]\s*|[>}]\s*)(ach\s+du\s+)$/i);
    if (atSent(mAchDu)) {
      s -= mAchDu[1].length;
    } else if (/^(?:$|[.!?,;:\n<])/.test(after)) {
      const mDuStuck = before.match(/(?:^|[\s>}([ {"'—-])(du\s+stück\s+)$/iu);
      if (atWord(mDuStuck)) s -= mDuStuck[1].length;
    }
  }
  if (/^(?:hurensohn|hundesohn|arsch(?:loch)?|w[i1!*]chser|spast|pisser|vollidiot|mistst[üu]ck|fotze|schlampe|drecks(?:kerl|ack|au)|schlappschwanz|schwanzlutscher|schwuchtel)/.test(compact) && /^(?:$|[.!?,;:\n<])/.test(after)) {
    const mDu = before.match(/(?:^|[\s>}([ {"'—-])(du\s+(?:(?:verf[i1!*]ckte[rn]?|abgefuckte[rn]?|bek[a@4]ckte[rn]?)\s+)?)$/iu);
    if (atWord(mDu)) s -= mDu[1].length;
  }
  if (/^(?:orospu|pi[çc]|d[öo]l\s+israf|g[öo]tveren|[sş]erefsiz)/.test(lower)) {
    const mTrPre = before.match(/(?:^|[.!?,;\n]\s*)((?:seni\s+gidi|tam\s+bir)\s+)$/i);
    if (atSent(mTrPre)) s -= mTrPre[1].length;
  }
  if (/(?:am[ıi]na|ecda[dt]|ana(?:n|m)|bac[ıi]|a[ğg]z[ıi]na\s+s[ıi1!*]+[çc])/.test(lower)) {
    const mTrPossPre = before.match(/(?:^|[.!?,;\n]\s*|-\s*)((?:bunun|senin|onun|hay)\s+)$/iu);
    if (atSent(mTrPossPre)) s -= mTrPossPre[1].length;
    const mTrPossPost = after.match(/^(\s+(?:senin|onun|bunun))(?=$|[.!?,;:\n]|\s+)/i);
    if (mTrPossPost) e += mTrPossPost[1].length;
  }

  // 2. Post-word pruning
  if (/^(?:f|ph)(?:[u*v@0#]*(?:c?k|x+k)|[u*v@0y#]*c+k)$/.test(compact)) {
    const mPost = after.match(/^(\s+(?:(?:that|this)\s+sh[i1!*y]+t|you|y'all|her|him|it|that|this|them|me|off|up))(?=$|[.!?,;:\n]|\s+(?:and|or|but|too|already|all|man|bro|dude|right|now)\b)/i);
    if (mPost) e += mPost[1].length;
  }
  if (/^p[i1!*]ss$/.test(compact)) {
    const mOff = after.match(/^(\s+off)(?=$|[.!?,;:\n]|\s+(?:and|or|but|already|man|bro|dude)\b)/i);
    if (mOff) e += mOff[1].length;
  }
  if (/^(?:g[o0]d)?d[a@4*]mn?$/.test(compact)) {
    const mIt = after.match(/^(\s+it)(?=$|[.!?,;:\n])/i);
    if (mIt) e += mIt[1].length;
  }
  if (/^(?:f[i1!*u*]ckt?|verp[i1!*]sst?)$/.test(compact)) {
    const mDePron = after.match(/^(\s+(?:dich|euch(?:\s+ins\s+knie)?|ihn|sie))(?=$|[.!?,;:\n<]|\s+(?:und|oder|aber|endlich|mal|einfach|aus|von|weg)\b)/i);
    if (mDePron) e += mDePron[1].length;
  }
  if (/^(?:s[iı1!*]*kt[iı1!*]*r|s[iı1!*]+key[iı]m|orospu|has+[iı1!*]*kt)/.test(lower)) {
    const mTrTail = after.match(/^(\s+(?:buradan|ya|be|lan))(?=$|[.!?,;:\n])/iu);
    if (mTrTail) e += mTrTail[1].length;
    if (/^s[iı1!*]*kt[iı1!*]*r/.test(lower)) {
      const mBir = before.match(/(?:^|[.!?,;\n]\s*|-\s*)(bir\s+)$/iu);
      if (atSent(mBir)) s -= mBir[1].length;
    }
  }

  // 3. Adjacent compound hyphen pruning (e.g. "Ain't no fuck-free holiday" -> "Ain't no free holiday")
  if (e === endIndex && /^-(?=[\p{L}\p{N}])/u.test(after)) {
    e += 1;
  } else if (s === startIndex && /(?<=[\p{L}\p{N}])-$/u.test(before)) {
    s -= 1;
  }

  // 4. Prune dangling clause-initial discourse conjunction when whole utterance collapses (e.g. "So fuck you!")
  if (beforeStart === 0 && s > 0 && /^(?:[\s"'(-]*)(?:so|well|and|but|then|yeah)(?:,\s*|\s+)$/i.test(fullText.slice(0, s)) && /^[\s.!?,;:"')-]*$/.test(fullText.slice(e))) {
    s = 0;
  }

  return { startIndex: s, endIndex: e };
}

function findProfanityMatches(text, context = null) {
  if (!text || typeof text !== 'string' || text.length < 2) {
    return [];
  }

  const normInfo = normalizeWithOffsets(text);
  const searchStr = normInfo ? normInfo.normText : text;

  if (searchStr.length < 2 || !_HAS_LETTER_OR_BRACKET.test(searchStr)) {
    return [];
  }

  const fl = (context && context.filterLanguages && typeof context.filterLanguages === 'object')
    ? context.filterLanguages
    : null;
  const customAllowSet = (context && Array.isArray(context.customAllowedWords) && context.customAllowedWords.length > 0)
    ? getCustomAllowedSet(context.customAllowedWords)
    : null;
  const customBlockedRe = (context && Array.isArray(context.customBlockedWords) && context.customBlockedWords.length > 0)
    ? getCustomBlockedData(context.customBlockedWords).re
    : null;

  const rawMatches = [];
  for (let i = 0; i < COMPILED_RULES.length; i++) {
    const langTag = RULE_LANG_TAGS[i];
    if (fl && langTag !== 'all' && fl[langTag] === false) continue;

    const rule = COMPILED_RULES[i];
    rule.lastIndex = 0;
    let m;
    while ((m = rule.exec(searchStr)) !== null) {
      if (!isAllowlisted(m[0], customAllowSet) && !isCleanByContext(m[0], searchStr, m.index, context)) {
        rawMatches.push({
          startIndex: m.index,
          endIndex: m.index + m[0].length
        });
      }
      if (m.index === rule.lastIndex) {
        rule.lastIndex++;
      }
    }
  }

  if (customBlockedRe) {
    customBlockedRe.lastIndex = 0;
    let cm;
    while ((cm = customBlockedRe.exec(searchStr)) !== null) {
      if (!customAllowSet || !customAllowSet.has(normalizeAllowlistKey(cm[0]))) {
        rawMatches.push({
          startIndex: cm.index,
          endIndex: cm.index + cm[0].length
        });
      }
      if (cm.index === customBlockedRe.lastIndex) {
        customBlockedRe.lastIndex++;
      }
    }
  }

  if (rawMatches.length === 0) return [];

  const protectedSpans = getProtectedSpans(searchStr);
  const matches = [];
  for (let i = 0; i < rawMatches.length; i++) {
    const rm = rawMatches[i];
    if (overlapsProtectedSpan(rm.startIndex, rm.endIndex, protectedSpans)) continue;

    let origStart = rm.startIndex;
    let origEnd = rm.endIndex;
    if (normInfo) {
      origStart = normInfo.starts[rm.startIndex];
      origEnd = normInfo.ends[rm.endIndex - 1];
      while (origEnd < text.length) {
        if (_ZW_SINGLE_RE.test(text[origEnd])) {
          origEnd++;
          continue;
        }
        const cp = text.codePointAt(origEnd);
        const ch = text.slice(origEnd, origEnd + (cp > 0xFFFF ? 2 : 1));
        if (_COMBINING_MARK_RE.test(ch)) {
          origEnd += ch.length;
          continue;
        }
        break;
      }
    }

    matches.push({
      word: text.slice(origStart, origEnd),
      startIndex: origStart,
      endIndex: origEnd
    });
  }

  if (matches.length <= 1) return matches;

  matches.sort((a, b) => a.startIndex - b.startIndex || b.endIndex - a.endIndex);
  const deduped = [matches[0]];
  for (let i = 1; i < matches.length; i++) {
    const curr = matches[i];
    const prev = deduped[deduped.length - 1];
    if (curr.startIndex < prev.endIndex) {
      if (curr.endIndex > prev.endIndex) {
        prev.endIndex = curr.endIndex;
        prev.word = text.slice(prev.startIndex, prev.endIndex);
      }
    } else {
      deduped.push(curr);
    }
  }
  return deduped;
}

/** Single-pass text filter over findProfanityMatches with seam-space cleanup. */
function filterTextContent(text, filterMode = 'remove', preserveFirst = false, censorChar = '*', context = null) {
  if (!text || typeof text !== 'string' || text.length < 2) {
    return { text, count: 0 };
  }

  const matches = findProfanityMatches(text, context);
  if (matches.length === 0) {
    return { text, count: 0 };
  }

  // Resolve replacement spans
  const ops = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    if (filterMode === 'remove') {
      ops.push(resolveCleanModeOp(text, m.startIndex, m.endIndex, m.word, context));
    } else if (filterMode === 'substitute') {
      ops.push(resolveSubstituteOp(text, m.startIndex, m.endIndex, m.word, context));
    } else {
      ops.push({
        startIndex: m.startIndex,
        endIndex: m.endIndex,
        replacement: censorMatchedString(m.word, filterMode, preserveFirst, censorChar)
      });
    }
  }

  // Merge overlapping ops
  ops.sort((a, b) => a.startIndex - b.startIndex || b.endIndex - a.endIndex);
  const mergedOps = [ops[0]];
  for (let i = 1; i < ops.length; i++) {
    const cur = ops[i];
    const prev = mergedOps[mergedOps.length - 1];
    if (cur.startIndex <= prev.endIndex) {
      if (cur.endIndex > prev.endIndex) prev.endIndex = cur.endIndex;
      if (!prev.replacement && cur.replacement) prev.replacement = cur.replacement;
    } else {
      mergedOps.push(cur);
    }
  }

  let out = '';
  let cursor = 0;
  let hadEmptyRemoval = false;
  let capNextClause = false;
  let lastNonEmptyRep = '';
  let lastNonEmptyEnd = -1;
  let cachedChainEnd = -1;
  let cachedChainNext = '';

  for (let i = 0; i < mergedOps.length; i++) {
    const op = mergedOps[i];
    if (
      op.replacement !== '' &&
      lastNonEmptyRep !== '' &&
      lastNonEmptyEnd === cursor &&
      op.startIndex > cursor &&
      /^[ \t]+$/.test(text.slice(cursor, op.startIndex)) &&
      /^\p{L}+$/u.test(op.replacement) &&
      lastNonEmptyRep.toLowerCase() === op.replacement.toLowerCase()
    ) {
      cursor = op.endIndex;
      lastNonEmptyEnd = op.endIndex;
      continue;
    }
    let before = text.slice(cursor, op.startIndex);
    if (capNextClause && before) {
      before = before.replace(/^(\s*)([a-zçğıöşüä])/u, (_, sp, ch) => sp + ch.toUpperCase());
      if (/\S/.test(before)) capNextClause = false;
    }
    out += before;

    if (op.replacement === '') {
      hadEmptyRemoval = true;
      // Unified markup/ASS/dash/sentence-start aware seam cleanup
      const restAfter = text.slice(op.endIndex, Math.min(text.length, op.endIndex + 40));
      const nextChar = restAfter[0] || '';
      const atOpener = out === '' || /(?:^|\n)(?:<[a-z][^>]*>\s*|\{\\[^}]+\}\s*|-\s*)+["“„]?$/i.test(out);
      const atSentStart = atOpener || /[.!?]\s+$/.test(out);
      if (atSentStart) {
        const trimmedOrig = text.slice(op.startIndex, op.endIndex);
        if (trimmedOrig[0] && trimmedOrig[0] === trimmedOrig[0].toUpperCase() && trimmedOrig[0] !== trimmedOrig[0].toLowerCase()) {
          capNextClause = true;
        }
      }
      if (atOpener && /^[.!?,;:]+\s*/.test(restAfter)) {
        const punctSkip = restAfter.match(/^[.!?,;:]+\s*/)[0].length;
        cursor = op.endIndex + punctSkip;
        continue;
      }
      if (/[.!?]\s+$/.test(out) && /^[.!?,;:]+\s*/.test(restAfter)) {
        const mSkip = restAfter.match(/^[.!?,;:]+\s*/);
        const skipped = mSkip[0];
        if (!/\s$/.test(skipped) && (op.endIndex + skipped.length >= text.length || text[op.endIndex + skipped.length] === '\n')) {
          out = out.replace(/ +$/, '');
        }
        if (/^,\s*/.test(skipped)) capNextClause = true;
        cursor = op.endIndex + skipped.length;
        continue;
      }
      if (out === '' && /^\s+(?:and|or|und|oder|ve)\s+/i.test(restAfter)) {
        const conjSkip = restAfter.match(/^\s+(?:and|or|und|oder|ve)\s+/i)[0].length;
        cursor = op.endIndex + conjSkip;
        continue;
      }
      // EN a <-> an automatic agreement reconciled against final emitted next token (O(N) cached lookahead)
      if (!context || !context.pageLang || context.pageLang.startsWith('en')) {
        const mCleanArt = /(?:^|\s)$/.test(out) ? out.match(/(?:^|[^\p{L}])(an?)(\s+)$/iu) : null;
        if (mCleanArt) {
          let effectiveNext;
          if (i < cachedChainEnd) {
            effectiveNext = cachedChainNext;
          } else {
            let nextEmitOffset = op.endIndex;
            let nextEmitToken = '';
            let k = i + 1;
            while (k < mergedOps.length && /^\s*$/.test(text.slice(nextEmitOffset, mergedOps[k].startIndex))) {
              if (mergedOps[k].replacement !== '') {
                nextEmitToken = mergedOps[k].replacement;
                break;
              }
              nextEmitOffset = mergedOps[k].endIndex;
              k++;
            }
            effectiveNext = nextEmitToken || text.slice(nextEmitOffset, Math.min(text.length, nextEmitOffset + 40));
            cachedChainEnd = k;
            cachedChainNext = effectiveNext;
          }
          const art = mCleanArt[1];
          const artSp = mCleanArt[2];
          if (art.length === 1 && /^\s*(?!(?:one|once|uni(?:form|que|t|vers|on|corn|sex|lat)|use[dr]?|usab|usag|util|euro|euph|euth|ukulele|utopia|ubiq|uran)\b)[aeiou]\p{L}/iu.test(effectiveNext)) {
            const fixed = art === 'A' ? 'An' : 'an';
            out = out.slice(0, out.length - art.length - artSp.length) + fixed + artSp;
          } else if (art.length === 2 && /^\s*(?!(?:hour|honest|honor|heir)\b)[bcdfghjklmnpqrstvwxyz]\p{L}/iu.test(effectiveNext)) {
            const fixed = art === 'AN' ? 'A' : (art[0] === 'A' ? 'A' : 'a');
            out = out.slice(0, out.length - art.length - artSp.length) + fixed + artSp;
          }
        }
      }
      if (
        i + 1 < mergedOps.length &&
        mergedOps[i + 1].replacement === '' &&
        /^,[ \t]*\r?\n[ \t]*$/.test(text.slice(op.endIndex, mergedOps[i + 1].startIndex))
      ) {
        out = out.replace(/ +$/, '');
        cursor = op.endIndex + 1;
        continue;
      }
      if (out.endsWith(', ') && /^[.!?,]/.test(restAfter)) {
        out = out.slice(0, -2);
      } else if (out.endsWith(',') && nextChar === ',') {
        out = out.slice(0, -1);
      } else if (out.endsWith('-') && /^,\s*/.test(restAfter)) {
        const commaSkip = restAfter.match(/^,\s*/)[0].length;
        cursor = op.endIndex + commaSkip;
        continue;
      } else if (out.endsWith(' ') && (nextChar === ',' || nextChar === '.' || nextChar === '!' || nextChar === '?' || nextChar === '\n' || op.endIndex === text.length)) {
        out = out.replace(/ +$/, '');
      } else if (out.endsWith(' ') && nextChar === ' ') {
        out = out.slice(0, -1);
      } else if ((atOpener || out.endsWith('...') || out.endsWith('\n')) && nextChar === ' ') {
        cursor = op.endIndex + 1;
        continue;
      }
    } else {
      let repText = op.replacement;
      if (capNextClause && repText) {
        repText = repText.replace(/^([a-zçğıöşüä])/u, ch => ch.toUpperCase());
        capNextClause = false;
      }
      out += repText;
      lastNonEmptyRep = repText;
      lastNonEmptyEnd = op.endIndex;
    }

    cursor = op.endIndex;
  }

  let tail = text.slice(cursor);
  if (capNextClause && tail) {
    tail = tail.replace(/^(\s*)([a-zçğıöşüä])/u, (_, sp, ch) => sp + ch.toUpperCase());
  }
  out += tail;

  if (hadEmptyRemoval) {
    // Strip orphan speaker dashes, double commas across lines, & empty/punctuation-only tagged lines
    out = out.replace(/,\s*\n\s*,\s*/g, ',\n').replace(/\s+-\s*[.!?,;:]*$/, '').replace(/^-\s*[.!?,;:]+\s*(?=-)/, '');
    out = out.replace(/(?:^|\n)(?:<\/?[a-z][^>]*>|\{\\[^}]+\}|[\s.!?,;:-])*(?=\n|$)/gi, '\n').replace(/^\n+|\n+$/g, '');
    out = out.replace(/(^|\n)-\s+-\s+/g, '$1- ');
    // Strip punctuation-only leftovers (including parameterized HTML / ASS wrappers) when whole utterance was profanity
    if (/^(?:<\/?[a-z][^>]*>|\{\\[^}]+\}|[\s.!?,;:-])*$/i.test(out)) {
      out = '';
    } else if (/^,[\s]*/.test(out)) {
      out = out.replace(/^,\s*/, '');
    }
    // Preserve opening capital letter if an opening curse clause was trimmed
    if (out && text[0] && text[0] === text[0].toUpperCase() && text[0] !== text[0].toLowerCase() && /^[a-zçğıöşüä]/u.test(out)) {
      const firstWordWasTrimmed = mergedOps[0] && mergedOps[0].startIndex === 0 && mergedOps[0].replacement === '';
      if (firstWordWasTrimmed) {
        out = out[0].toUpperCase() + out.slice(1);
      }
    }
  }

  return { text: out, count: matches.length };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ALLOWLIST,
    PROFANITY_PATTERNS,
    COMPILED_RULES,
    isAllowlisted,
    isCleanByContext,
    censorMatchedString,
    substituteMatchedString,
    resolveSubstituteOp,
    resolveCleanModeOp,
    expandRemovalSpan,
    harmonizeGotStem,
    harmonizeGotToArka,
    harmonizeGotToPopo,
    filterTextContent,
    findProfanityMatches
  };
}

# CleanWeb Filter — Transformation & Context-Guard Examples

> **Note:** Profanity roots in the examples below are masked with `***` for documentation clarity. In browser usage, CleanWeb detects the full unmasked words as well as Unicode homoglyph, leetspeak, separator-split, and zero-width evasions.

---

## 1. Substitute Mode *(Default)*

Substitute mode replaces profanity with natural, context-aware mild wording that preserves case, idioms, gender, and grammatical inflection across English, German, and Turkish. CleanWeb **never** emits religious or sacred names (`Allah`, `God`, `Gott`, `Tanrı`, `OMG`, `Lord`, `Jesus`, `Christ`) or `lanet` / `lanet olsun`.

### English
- `"Shut the f*** up!"` → `"Shut the heck up!"`
- `"a sh***y day"` → `"an awful day"`
- `"You are an A**."` → `"You are terrible."`
- `"a f***load of money"` → `"a ton of money"`
- `"Holy f***ing sh**."` → `"Oh boy."`
- `"b***h"` → `"baddie"` · `"son of a b***h"` → `"jerk"` · `"b***hing"` → `"complaining"` · `"b***hy"` → `"snarky"`

### German
- `"Ich erschieße deine Sch***katze!"` → `"Ich erschieße deine blöde Katze!"`
- `"Weil du eine Schw***tel bist?"` → `"Weil du eine Nervensäge bist?"`
- `"Du bist ein verf***tes Ar***loch!"` → `"Du bist ein mieses Ekel!"`
- `"zur f***freien Zone"` → `"zur stressfreien Zone"` · `"eine ar***lochfreie Zone"` → `"eine ekelfreie Zone"`

### Turkish
- `"s***ecekmişsin"` → `"mahvedecekmişsin"`
- `"g***ündekileri"` → `"arkandakileri"`
- `"Aptal mıyım?"` → `"Akılsız mıyım?"` *(same mild substitute for `salak`, `geri zekalı`, `beyinsiz`)*
- `"S***tir et onu."` → `"Boş ver onu."`
- `"Siz yav***klara"` → `"Siz terbiyesizlere"`
- `"s***iş-"` → `"yakınlaş-"`
- Sentence-final filler (`"am*** koyayım"`) → `"be"`

---

## 2. Clean / Remove Mode

Clean mode removes profanity together with dangling helper words and repairs surrounding grammar:

- **Automatic `a ↔ an` agreement:** `"What a f***ing idiot."` → `"What an idiot."`
- **Compound root noun preservation:** `"deine Sch***katze"` → `"deine Katze"`
- **Subtitle & tag integrity:** Strips orphan punctuation while preserving HTML and SubStation subtitle tags (`<font ...>`, `{\an8}`).
- **Transitive & grammar fallback:** Transitive `"f***"` preserves clause grammar (`do` / `doing` / `did` / `messing`), and adjectival compounds (such as German `-frei*` forms) fall back to mild wording when deletion would break sentence structure.
- **Filler removal:** Standalone exclamations (`"Holy f***ing sh**."`) and sentence-final Turkish fillers collapse cleanly to empty strings.

---

## 3. Censor Mode

- **Single-pass masking:** Replaces matched spans with `*`, `#`, or `•` without double-counting.
- **Optional first-letter preservation:** Keeps the leading character visible (e.g., `f***`, `s***`) in a UTF-16 surrogate-safe way.

---

## 4. Context & False-Positive Guards

CleanWeb protects technical strings, benign homographs, and everyday vocabulary across all three languages:

- **Code, Identifiers & Network Strings:** `@handles`, URLs (`https://`, `http://localhost`, IPv4, IPv6), Windows/UNC/POSIX file paths, `snake_case` identifiers, and code editors (`<pre>`, `<code>`, Monaco/CodeMirror) are left untouched.
- **English / Latin / Financial Contexts:** `"Moby D***"` (novel title), `"smoke a f*g"` / `"f*g break"`, `"summa cum laude"`, `"cum dividend"` (financial/Latin), `"Scunthorpe"`, `"shiitake"`, `"cocktail"`, `"gotten"`, `"hard-on"`, `"horny"`.
- **German Contexts:** `"Gott"`, `"d***"` in German prose (meaning *thick*), `"A** 100 mg"` (medication), `"A** im Ärmel"` (ace up the sleeve), `"Hund wedelt mit dem Schw***"` (animal tail), `"Drecksarbeit"` (chore), `"pusten"` (to blow).
- **Turkish Contexts:** `"öfke"`, `"kaşarlı tost"`, `"sıçan"` / `"sıçrama"`, `"pusu"` / `"pustu"`, `"bokeh"` / `"boksör"`, `"Ankara"`, `"Boka Bay"` / `"boka biljetter"`.
- **Script Isolation:** Pure Cyrillic (Russian/Ukrainian) and pure Greek prose are ignored; confusable homoglyph normalization activates only on mixed-script evasion tokens.

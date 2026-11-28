# Voice Khata

Voice Khata is a voice-first ledger for a small Indian shop: udhaar (credit), payments, and stock. The shopkeeper talks the way they already talk at the counter, in Hindi, Hinglish, Bengali or Indian English. The app reads the line back in one sentence and writes it only after a spoken **haan** or a tap.

Built for the Scaler × Wispr Flow Hackathon, Round 2. Theme: **Livelihoods and small business**.

The phone is the source of truth. The ledger lives in IndexedDB and the app is a mobile-first PWA, so the counter keeps working when the network does not.

## Quick start

```bash
docker compose up --build
```

No `.env` file and no API key are required. Then open [http://localhost:4180](http://localhost:4180).

Copy `.env.example` to `.env` only if you want the optional Sarvam voice:

```bash
cp .env.example .env
# set SARVAM_API_KEY, then
docker compose up --build
```

For local development without Docker:

```bash
npm install
npm test
npm run dev
```

The dev server runs at `http://localhost:4179`. `npm start` serves a production build on port 4180.

## Environment

| Variable | Required | What it does |
| --- | --- | --- |
| `SARVAM_API_KEY` | No | Optional Sarvam AI key. The Node server proxies speech-to-text and text-to-speech. The browser never sees the key. Leave it empty and the app uses the Web Speech API. |
| `PORT` | No | Port inside the container. Defaults to `4180`, which `docker-compose.yml` publishes. |

## Screens

- **Home** — total due, a large push-to-talk button, and three chips: Udhaar, Payment, Stock.
- **Confirmation sheet** — one spoken sentence, then Haan or Nahi. Nothing is saved before that.
- **Khata** — who owes what, and each customer's entries.
- **Stock** — quantities, low-stock marks, and recent in/out.
- **Morning briefing** — yesterday, today, total due, top seller, low stock. Read aloud, or open a `wa.me` link / the phone share sheet. There is no WhatsApp API.
- **Settings** — shop name, language (`hi-IN`, `bn-IN`, `en-IN`), demo shop, erase, and the typed-input toggle.

Typed input is off until you turn it on under Settings (“Type instead of the mic”). Voice stays the primary path. Judges can use the toggle when a microphone is not available.

## Architecture

One container.

```text
Browser (PWA)
  Web Speech API  ── speech-to-text (hi-IN, bn-IN, en-IN)
  speechSynthesis ── spoken confirmation and briefing
        │
        │  optional, only if SARVAM_API_KEY is set
        ▼
  POST /api/sarvam/stt   ──►  api.sarvam.ai  (saaras:v4, translit)
  POST /api/sarvam/tts   ──►  api.sarvam.ai  (bulbul:v3)
        │
        ▼
  Rule parser (no model, deterministic)
        │
        ▼
  Confirmation  ── yes / tap ──►  IndexedDB on this phone
```

The Node server only serves the built app and, when a key exists, proxies Sarvam. There is no database server and no account.

## Voice commands

Amounts understand shop speech, including **saadhe char sau** (450), **do hazaar** (2000), **char sau pachaas** (450), dedh sau (150), dhai sau (250), paune char sau (375) and savva do sau (225). The same lines work in Devanagari and in Bengali script. `npm test` checks every sentence below.

**Udhaar and payment**

- `Ramesh ko saadhe char sau ka udhaar likh do`
- `Sharma ji ne do hazaar diye`
- `char sau pachaas rupaye udhaar Raju pe`
- `Priya ko dedh sau ka chawal udhaar`
- `रमेश को साढ़े चार सौ का उधार लिख दो`
- `রমেশকে সাড়ে চারশো টাকা উধার`
- `দুই হাজার টাকা দিয়েছে শর্মা`
- `add 450 credit for Ramesh`
- `Ramesh paid 2000`

**Stock**

- `Maggi das packet aaya`
- `Parle-G paanch packet bika`
- `atta do kilo stock mein jodo`
- `Surf teen packet khatam`
- `10 packets of Maggi came in`
- `मैगी दस पैकेट आया`

**Questions and the morning briefing**

- `is hafte sabse zyada kya bika`
- `kaun kaun paise dene wale hain`
- `Ramesh ka kitna baaki hai`
- `aaj ka hisaab sunao` / `morning briefing`
- `আজকে সবচেয়ে বেশি কী বিক্রি হয়েছে`
- `কার কার টাকা বাকি`

**Undo, correct, yes, no**

- `undo` / `pichla entry hata do` / `galat ho gaya wapas karo`
- `Ramesh ka udhaar char sau kar do`
- `amount do hazaar nahi saadhe char sau tha`
- `haan` / `theek hai` / `হ্যাঁ` / `ঠিক আছে`
- `nahi` / `না`

**When it will not guess**

- No name, or no amount: it asks you to say the line again. It does not invent a figure.
- Two customers share a name (`Ramesh Gupta` and `Ramesh Yadav`): it asks which one.
- A name that is not in the khata: the confirmation says it is a new customer, and waits.
- Noise (`asdf qwerty`): “Samajh nahi aaya. Dobara boliye.”

## Demo script (about 3 minutes)

1. Open the app. In Settings, tap **Load a demo shop**, then come back to Home. Point at the total due and the mic.
2. Hold the story: “Ramesh took rice on credit.” Tap the mic and say `Ramesh ko saadhe char sau ka udhaar likh do`. The sheet says 450 and waits. Say `haan` or tap **Haan, likh do**.
3. Say `Sharma ji ne do hazaar diye` and confirm the payment.
4. Say `Maggi das packet aaya` and confirm stock in. Open Stock and show Maggi.
5. Ask `is hafte sabse zyada kya bika`, then `kaun kaun paise dene wale hain`.
6. Open **Hisaab**, tap **Read it out**, then **Send on WhatsApp**. The link is `wa.me` with the briefing text. Nothing is sent by itself.
7. Say `undo` and confirm, so the last line comes off the khata.
8. If the room is noisy, show Settings → typed input, type one line, and confirm it the same way.

## Dependencies

- **Web Speech API** — `SpeechRecognition` (`webkitSpeechRecognition`) for hi-IN, bn-IN and en-IN, and `speechSynthesis` for the spoken reply. No key. Chrome sends that audio to the browser’s speech service, so listening needs a network even though the ledger does not.
- **Sarvam AI** (optional) — `saaras:v4` speech-to-text in transliteration mode, and `bulbul:v3` text-to-speech. Used only when `SARVAM_API_KEY` is set, and only from the server.
- The parser is local and rule-based. It does not call a language model.

## Tests

```bash
npm test
```

## Limitations

- The parser covers the command list above, including mixed Hindi-English and Bengali shop speech. It is not a general conversation model.
- Listening in Chrome needs the browser speech service. Saving, reading the khata, and the typed fallback work offline after the app has loaded once.
- There is no multi-phone sync. Export is the morning briefing on WhatsApp, opened by the shopkeeper.

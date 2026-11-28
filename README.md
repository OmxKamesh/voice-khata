# Voice Khata

Voice Khata is a voice-first ledger for a small Indian shop: udhaar (credit), payments, and stock. The shopkeeper talks the way they already talk at the counter, in Hindi, Hinglish, Bengali or Indian English. The app reads the line back in one sentence and writes it only after a spoken **haan** or a tap.

**Demo video:** https://youtu.be/jNLKWr-NkVg

Built for the Scaler × Wispr Flow Hackathon, Round 2. Theme: **Livelihoods and small business**.

The phone is the source of truth. The ledger lives in IndexedDB and the app is a mobile-first PWA, so the counter keeps working when the network does not.

## How this was built

- **Base code:** provided to the team as a zip (Voice Khata source). It is pushed here as it was received, together with the changes below.
- **Changes after that**, made with AI coding assistance and tested by the team against `product-spec-full.txt`:
  - All eight utterances from the spec are understood (the base parser handled two), with Devanagari and Bengali versions in the tests.
  - The confirmation repeats the amount in digits and words, flags new customers and very large amounts, and listens for "haan" by itself.
  - While a confirmation is open, a second voice or an unrelated line is ignored. "nahi, 500" corrects the amount.
  - Cartons are converted to packets when the pack size is known; otherwise the app asks once.
  - The morning briefing adds slow-moving stock and days owed, with a WhatsApp reminder per customer.
  - Retry, two short guesses, and the "kaunsa?" fallback when a line is not understood.
  - Offline voice notes.
  - Khata and Stock speak when opened; Settings adds auto language, voice on/off and replay of the last confirmation.

## Quick start

```bash
docker compose up --build
```

No `.env` file and no API key are required. Then open [http://localhost:3000](http://localhost:3000).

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

The dev server runs at `http://localhost:4179`. `npm start` serves a production build on port 3000.

## Environment

| Variable | Required | What it does |
| --- | --- | --- |
| `SARVAM_API_KEY` | No | Optional Sarvam AI key. The Node server proxies speech-to-text and text-to-speech. The browser never sees the key. Leave it empty and the app uses the Web Speech API. |
| `PORT` | No | Port inside the container. Defaults to `3000`, which `docker-compose.yml` publishes. |

## Screens

- **Home** — total due, a full-width push-to-talk button (tap to start and stop, or hold and release), a large "I heard…" line, the last saved entry in one line, and three chips: **Udhaar likho**, **Stock update**, **Subah ki briefing**.
- **Confirmation sheet** — one spoken sentence that repeats the amount in digits and words ("450, char sau pachaas"), then the app listens for **haan**. Haan / Nahi / Badlo buttons are there too. Nothing is saved before a yes.
- **Khata** — customers with running balance and last date. Opening a name speaks the balance and the last two entries.
- **Stock** — item, quantity, last in / last out, pack size. Opening an item speaks the quantity and whether it is running low.
- **Morning briefing** — play button, then a checklist: **reorder** (about to run out), **slow items** (sold 1 or less in 7 days, could be discounted) and **money due** with days since last payment. Each name has **Send WhatsApp reminder**, which opens the phone's share sheet or WhatsApp with a prefilled message. There is no WhatsApp API.
- **Settings** — shop name, language (**Auto / mixed**, Hindi, Bengali, English), voice replies on/off, **play last confirmation again**, typed-input toggle, Sarvam toggle, demo shop, erase.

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

**The eight lines from the product spec** (all tested)

- `Ramesh ji ko 450 rupaye ka saman udhaar diya.`
- `Ramesh ji ne 200 rupaye vapas kiye.`
- `Parle-G ke 10 carton aaye.` (10 carton = 240 packet when the pack size is known; otherwise it asks "Ek carton mein kitne packet?")
- `Parle-G ke 4 packets bik gaye.`
- `Is hafte sabse zyada kya bika?`
- `Kiska paisa baaki hai?`
- `Subah ki briefing sunao.`
- `Last wali entry hatao` / `Galat hai, 350 kar do.`

**Undo, correct, yes, no**

- `undo` / `pichla entry hata do` / `galat ho gaya wapas karo`
- `Ramesh ka udhaar char sau kar do`
- `amount do hazaar nahi saadhe char sau tha`
- `haan` / `theek hai` / `হ্যাঁ` / `ঠিক আছে`
- `nahi` / `না`

**When it will not guess**

- No name, amount, item or quantity: it asks one short question and listens.
- Not understood: first "Main dobara sun lu?" and it listens again, with up to two short guesses (for example "Ramesh · ₹300 Udhaar?" / "Ramesh · ₹300 Payment?"). After a second miss: "Abhi samajh nahi aaya. Udhaar, payment, stock, ya briefing — kaunsa?" and it waits.
- Two customers share a name (`Ramesh Gupta` and `Ramesh Yadav`): it speaks both names and asks which one. You can answer by voice.
- A name that is not in the khata: "Anil naya customer hai, … save karun?"
- A very large amount (₹20,000 or more) or quantity (500 or more): it says so before asking.
- While a confirmation is open, only haan, nahi or a corrected number count ("nahi, 500"). Another voice or an unrelated line is ignored and it asks "Haan ya nahi boliye" once.
- Empty ledger: "Kiska paisa baaki hai?" says there are no entries yet and invites the first one. It never invents a name or a balance.
- No network: Chrome's speech-to-text needs a connection. When the phone is offline, the mic records a **voice note** and keeps it on the phone. Back online, with Sarvam it is transcribed and confirmed; without Sarvam the app plays the note and asks the owner to say it again.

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

- **Auto / mixed language** replies in the language of what was heard. With Sarvam on, Sarvam detects Hindi, Bengali or English for each line by itself. Without Sarvam, Chrome's speech-to-text listens in one language at a time: Hindi (which also catches Hinglish and Indian English) unless you pick বাংলা in Settings.
- The parser covers the command list above, including mixed Hindi-English and Bengali shop speech. It is not a general conversation model.
- Listening in Chrome needs the browser speech service. Saving, reading the khata, and the typed fallback work offline after the app has loaded once.
- There is no multi-phone sync. Export is the morning briefing on WhatsApp, opened by the shopkeeper.

## Guide-first (Madad)

On first open the app does not wait blank. It explains what it can do (udhaar, payment, stock, questions, morning briefing, with example phrases), asks "Aapki sabse badi problem kya hai?", then states the main problem from the shop data and the next step (for example "Ramesh ka 4,450 rupaye 2 din se baaki hai. Reminder bhejein?"), and asks "Koi aur problem hai?". The **Madad** button on the home screen opens it again. The morning briefing now ends with one "Aaj ka pehla kaam" line. Logic is in `src/guide.ts`, the screen in `src/screens/Guide.tsx`, tests in `tests/guide.test.ts`. Works offline with the demo shop.

# Voice Khata

A shopkeeper should not have to know what to ask. Voice Khata speaks first.

Most AI tools wait. Voice Khata leads: a short spoken interview (what the shop sells, who owes money, how udhaar is tracked today, what hurts), a draft the shopkeeper hears back, and a save only after **haan**. After that it keeps suggesting the next step. On the sample shop that sounds like “Ramesh ji ka 4,000 baaki hai … din se, reminder bhej doon?” A debt just spoken in the interview has no day count yet, because it was entered now.

Built by OMX Digital for the Scaler × Wispr Flow “India Runs on Voice” finale. Hindi, Hinglish, Bengali and Indian English. The ledger stays on the phone.

**Demo video of the earlier build:** https://youtu.be/Dba4CHOp8nM

## 60-second demo (no microphone)

This path does not use the mic, so a noisy hall cannot stall it. It loads a sample shop, speaks the next step, then writes one real entry through the same confirm-and-haan path as a spoken command. Haan is automatic. Nothing is sent on WhatsApp unless someone taps the reminder.

1. Open the app. Tap **60 second demo, sample shop, mic nahi**. Or open `/?demo=1`. This replaces the khata on this phone with the sample shop, then adds one entry.
2. Listen. The card says who owes money and asks before any reminder.
3. The app shows “Ramesh ko paanch sau ka udhaar likh do”, repeats the amount, then saves on its own.
4. The card updates. Tap the mic only if you want to continue live.

To set up an empty shop by voice instead: open `/?interview=1`, or tap **Awaaz se khata banao**. Answer by speaking, by tapping an example, or by typing if the room is loud. Each fact is repeated. The khata is written only after **Haan, bana do**.

## Run

```bash
docker compose up --build
```

Open http://localhost:3000. No API key is required.

```bash
npm install
npm test
npm run dev    # http://localhost:4179
npm start      # production build on port 3000
```

On a phone, use Chrome. The first time, allow the microphone (lock icon → Microphone → Allow). Add to Home Screen if you want the icon. The ledger, the scripted demo and typed answers work after the app has loaded once, even if the network drops. Live speech-to-text needs a connection.

## Voice: who listens and who speaks

The app talks to voice providers only through its own small server proxy (`server/voice-api.mjs`). The same proxy runs in the Node server (`server/index.mjs`, Docker) and as Cloudflare Pages Functions (`functions/api/`). The API keys stay on the server and are never sent to the browser.

| Direction | Order |
| --- | --- |
| **Listening** (speech to text) | Sarvam speech-to-text, model `saarika:v2.5`, then Chrome's Web Speech API. |
| **Speaking**, Hindi / Hinglish / Indian English | Cartesia `sonic-3` (stock voice "Meera"), then Sarvam `bulbul:v3` (speaker `priya`), then the browser's `speechSynthesis`. |
| **Speaking**, Bengali | Sarvam `bulbul:v3`, then Cartesia `sonic-3`, then the browser's `speechSynthesis`. |

The proxy answers `POST /api/tts` with audio and an `x-voice-provider` header (`cartesia` or `sarvam`) so you can see which voice spoke. `GET /api/config` tells the app which keys are set, without revealing them. If a provider fails or no key is set, the next one in the chain is used, down to the browser voice. If Sarvam returns no transcript, the app listens once with the browser. Offline, a recording is kept on the phone as a voice note.

Wispr Flow is not part of the app's runtime voice. It is the dictation tool used to build Voice Khata for the Scaler × Wispr Flow hackathon.

## Environment

Copy `.env.example` to `.env` only to turn on the server voices. Never commit a key.

| Variable | Required | What it does |
| --- | --- | --- |
| `CARTESIA_API_KEY` | No | Cartesia text-to-speech (`sonic-3`). |
| `CARTESIA_VOICE_ID` | No | Cartesia stock voice id. Default: Meera, a friendly Hindi female voice. |
| `SARVAM_API_KEY` | No | Sarvam speech-to-text (`saarika:v2.5`) and text-to-speech (`bulbul:v3`). |
| `SARVAM_TTS_SPEAKER` | No | bulbul:v3 speaker. Default `priya`. |
| `SARVAM_TTS_MODEL` | No | Default `bulbul:v3`. `bulbul:v2` is retired, so the proxy ignores it. |
| `SARVAM_STT_MODEL` | No | Default `saarika:v2.5`. |
| `ALLOWED_ORIGINS` | No | Extra browser origins allowed to call `/api`, comma separated. `https://omxkamesh.github.io` and localhost are allowed already. |
| `PORT` | No | Default `3000`. |

With the Node server, pass the keys from files without printing them, for example:

```bash
docker compose --env-file .env up --build
```

## Where it is hosted

- **GitHub Pages (live, static):** https://omxkamesh.github.io/voice-khata/ is built from the `gh-pages` branch. GitHub Pages cannot run the proxy, so on this URL listening and speaking use the browser's Web Speech API unless the build points at a proxy (`VITE_API_BASE=https://<proxy-host>`).
- **Cloudflare Pages (app + proxy on one free HTTPS URL):** `functions/` holds the proxy. Deploying needs a free Cloudflare account:
  1. `npx wrangler login` (sign in or sign up with kamesh@omxdigital.ai)
  2. `npm run deploy`
  3. `npx wrangler pages secret put CARTESIA_API_KEY --project-name voice-khata`
  4. `npx wrangler pages secret put SARVAM_API_KEY --project-name voice-khata`
  5. `npm run deploy` again so the new deployment picks up the secrets.

  To check it: `curl -s https://voice-khata.pages.dev/api/config` and
  `curl -s -D - -o out.wav -X POST https://voice-khata.pages.dev/api/tts -H 'content-type: application/json' -d '{"text":"Namaste ji","language_code":"hi-IN"}'` should show `x-voice-provider: cartesia`.

## What the counter already understands

Speak naturally, hear one sentence back, say **haan**. Nothing is written before that. A second voice during a confirmation is ignored. “nahi, 500” corrects the amount.

- `Ramesh ko saadhe char sau ka udhaar likh do`
- `Sharma ji ne do hazaar diye`
- `Maggi das packet aaya` / `Parle-G ke 10 carton aaye` (asks the pack size once if it does not know)
- `is hafte sabse zyada kya bika` / `kaun kaun paise dene wale hain` / `Subah ki briefing sunao`
- `undo` / `Last wali entry hatao`

The same lines are tested in Devanagari and Bengali. `npm test` is the list.

**Send WhatsApp reminder** opens `wa.me` with a message. It does not send by itself. There is no WhatsApp API and no price list: a slow-item suggestion tells the shopkeeper to offer a discount at the counter, and says the app does not store prices.

## Limits

- The interview and the suggestions are guided lines, not an open chatbot.
- Auto language follows the line that was heard. Without Sarvam, Chrome listens in one language at a time: Hindi (which also catches Hinglish and Indian English) unless Settings is on বাংলা.
- One phone. No account and no sync.
- The server voices (Cartesia, Sarvam) on a public URL need the keys set on a host that can run the proxy, such as Cloudflare Pages. The app does not ship a key.

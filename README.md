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

## Environment

Copy `.env.example` to `.env` only for the optional Sarvam voice. Never commit a key. The browser never sees it.

| Variable | Required | What it does |
| --- | --- | --- |
| `SARVAM_API_KEY` | No | Server-side Sarvam speech-to-text (`saaras:v4`) and text-to-speech. Empty: Chrome Web Speech listens and `speechSynthesis` speaks. |
| `SARVAM_TTS_SPEAKER` | No | bulbul:v3 voice. Default `priya`. `shubh` is the other one already used in the earlier build. A bad name falls back to the browser voice. |
| `SARVAM_TTS_MODEL` | No | Default `bulbul:v3`. |
| `PORT` | No | Default `3000`. |

If Sarvam returns nothing, the app listens once with the browser. If the browser has no network, the recording is kept on the phone as a voice note.

## Deploy on a free HTTPS URL

`npm run deploy` builds, tests, and uploads to **Cloudflare Pages** (free TLS, no paid plan). The first time only the account owner can do this:

1. Create a free Cloudflare account.
2. `npx wrangler login`
3. `npm run deploy`
4. In the Pages project **voice-khata**, set `SARVAM_API_KEY` if you want Sarvam on that URL. Leave it empty and the site still runs on the browser voice. Optional: `SARVAM_TTS_SPEAKER=priya`.

The `functions/` folder proxies Sarvam so the key stays on Cloudflare.

**GitHub Pages** is the other free path. Push this repo and enable Pages with GitHub Actions (`.github/workflows/pages.yml`). That URL has no Sarvam proxy: listening uses Chrome’s Web Speech API. The scripted demo does not need either.

There is no public URL until one of those logins is done. This environment cannot sign in as the owner.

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
- Sarvam on the public site needs the owner’s key in Cloudflare. The app does not ship a key.

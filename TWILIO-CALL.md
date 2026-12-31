# Voice Khata Call: Twilio ConversationRelay phone agent (local build)

Branch `twilio-hackathon`. Local only, not pushed. Spec: `/workspace/hackathon/voice-khata-twilio/SPEC.md`.

A kirana owner calls a number and keeps the udhaar khata by voice in Hindi, Bengali or mixed speech. The agent reads every entry back and writes it only after a clear "haan" that comes after the read-back has finished. It then sends an SMS confirmation (mocked for now) and updates a live dashboard. Requests to make payments or change bank or UPI details are refused.

## Run locally (no Twilio account needed)

```bash
npm install
npm run twilio:start          # http://localhost:3000  (dashboard at /dashboard)
npm run twilio:sim            # in another terminal: replays Hindi, Bengali and mixed calls
npm test
```

Environment (all optional locally):

| Variable | Use |
| --- | --- |
| `PORT` | Default 3000. |
| `PUBLIC_URL` | Public https URL; used for the wss URL in TwiML and for signature checks. |
| `TWILIO_AUTH_TOKEN` | When set, webhooks and the WebSocket upgrade must carry a valid `X-Twilio-Signature`. Off in local mode. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_SMS_FROM` | With the auth token, sends real SMS. Otherwise SMS is mocked. |
| `LEDGER_FILE` | JSON file to keep the khata between restarts. |
| `DASHBOARD_KEY` | If set, `/dashboard?key=...` is required. |

## Files

- `server/twilio/server.ts`: HTTP routes (`/twilio/voice` TwiML, `/twilio/after`, `/dashboard`, `/dashboard/events`), WebSocket `/ws/voice`, signature checks.
- `server/twilio/session.ts`: per-call state machine and the save gate, the only code that writes the ledger.
- `server/twilio/guard.ts`: refuses payment, transfer, bank, UPI, OTP and PIN requests before the parser runs.
- `server/twilio/store.ts`: server-side ledger with the same behaviour as `src/commit.ts` (which uses browser IndexedDB).
- `server/twilio/sms.ts`: mock sender and a Twilio sender for later.
- `server/twilio/prep.ts`: phone transcript fixes (Bengali "ছয়শো", romanised "hyan").
- `server/twilio/dashboard.html`: live dashboard.
- `server/twilio/simulate.ts`: local ConversationRelay simulator.
- `tests/twilio-session.test.ts`, `tests/twilio-server.test.ts`, `tests/twilio-break.test.ts`.

The ledger brain is reused unchanged from `src/parser`, `src/interpret.ts`, `src/copy.ts`, `src/lang.ts` and `src/stats.ts`.

## Rules enforced in code

1. Save only if a draft is open, its read-back finished playing with no interruption, the draft still matches what was read back, the reply is a yes ("haan", "haan ji", "हाँ", "হ্যাঁ", "hyan", "yes"), and it was not saved already.
2. "haan" spoken while the read-back is playing, or after an interruption, repeats the read-back and saves nothing.
3. Keypad digits never confirm. Hang-up drops an unsaved draft.
4. The guard runs before everything else, in every state.

## Known limits

- ConversationRelay sends no "playback finished" event, so the end of the read-back is estimated from its length (70 ms per character, at least 1.2 s). Tune on real calls.
- Whether ConversationRelay accepts Bengali `bn-IN` is untested until a live call.
- SMS is mocked. Real SMS needs the upgraded Twilio account.
- Status: 0 pilot users. Demo data is the sample shop "Lakshmi Kirana".

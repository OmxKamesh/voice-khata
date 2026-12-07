/**
 * Voice provider proxy shared by the Node server (server/index.mjs) and Cloudflare Pages Functions (functions/api/*).
 *
 * Keys live only here, on the server (SARVAM_API_KEY, CARTESIA_API_KEY). The browser never receives them.
 *
 * Speech out (POST /api/tts, JSON { text, language_code }):
 *   Hindi / Hinglish / English: Cartesia sonic-3 -> Sarvam bulbul:v3 -> 502 (browser voice)
 *   Bengali:                    Sarvam bulbul:v3 -> Cartesia sonic-3 -> 502 (browser voice)
 *   Success: audio bytes (audio/wav) + header x-voice-provider: cartesia | sarvam
 * Speech in (POST /api/sarvam/stt, multipart audio): Sarvam speech-to-text, model saarika:v2.5. On error the browser falls back to Web Speech.
 * GET /api/config: { stt: bool, tts: bool, cartesia: bool, sarvam: bool, providers: { tts: [...], bengaliTts: [...], stt: [...] } }
 */

export const CARTESIA_VERSION = "2026-08-14";
export const CARTESIA_MODEL = "sonic-3";
/** Cartesia stock voice "Meera": friendly, approachable Hindi female for everyday interactions. */
export const CARTESIA_DEFAULT_VOICE_ID = "a81fccdc-5595-4dfc-ae76-4de6a515b8a2";
export const SARVAM_TTS_MODEL = "bulbul:v3";
export const SARVAM_STT_MODEL = "saarika:v2.5";

const MAX_TTS_CHARS = 1500;
const MAX_STT_BYTES = 8_000_000;
const PROVIDER_TIMEOUT_MS = 15_000;

const DEFAULT_ALLOWED_ORIGINS = [
  "https://omxkamesh.github.io",
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
  /^https:\/\/[a-z0-9-]+\.voice-khata\.pages\.dev$/,
  "https://voice-khata.pages.dev",
];

function clean(value) {
  return String(value || "").trim();
}

export function ttsOrder(languageCode) {
  return clean(languageCode).toLowerCase().startsWith("bn") ? ["sarvam", "cartesia"] : ["cartesia", "sarvam"];
}

function corsHeaders(request, env) {
  const origin = request.headers.get("origin");
  if (!origin) return {};
  const extra = clean(env.ALLOWED_ORIGINS)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const self = new URL(request.url).origin;
  const allowed =
    origin === self ||
    extra.includes(origin) ||
    DEFAULT_ALLOWED_ORIGINS.some((rule) => (typeof rule === "string" ? rule === origin : rule.test(origin)));
  if (!allowed) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-expose-headers": "x-voice-provider",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...cors },
  });
}

function audio(bytes, type, provider, cors) {
  return new Response(bytes, {
    status: 200,
    headers: {
      "content-type": type || "audio/wav",
      "cache-control": "no-store",
      "x-voice-provider": provider,
      ...cors,
    },
  });
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function cartesiaLanguage(languageCode) {
  const code = clean(languageCode).toLowerCase();
  if (code.startsWith("bn")) return "bn";
  if (code.startsWith("en")) return "en";
  return "hi";
}

async function cartesiaTts(text, languageCode, env, fetchImpl) {
  const key = clean(env.CARTESIA_API_KEY);
  if (!key) return null;
  try {
    const res = await fetchImpl("https://api.cartesia.ai/tts/bytes", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "cartesia-version": clean(env.CARTESIA_VERSION) || CARTESIA_VERSION,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model_id: clean(env.CARTESIA_TTS_MODEL) || CARTESIA_MODEL,
        transcript: text,
        voice: { mode: "id", id: clean(env.CARTESIA_VOICE_ID) || CARTESIA_DEFAULT_VOICE_ID },
        language: cartesiaLanguage(languageCode),
        output_format: { container: "wav", encoding: "pcm_s16le", sample_rate: 24000 },
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength < 100) return null;
    const type = res.headers.get("content-type") || "audio/wav";
    return { bytes, type: type.startsWith("audio/") ? type : "audio/wav" };
  } catch {
    return null;
  }
}

async function sarvamTts(text, languageCode, env, fetchImpl) {
  const key = clean(env.SARVAM_API_KEY);
  if (!key) return null;
  const lang = ["hi-IN", "bn-IN", "en-IN"].includes(languageCode) ? languageCode : "hi-IN";
  // bulbul:v3 only. Never fall back to the retired bulbul:v2.
  const model = clean(env.SARVAM_TTS_MODEL).startsWith("bulbul:v3") ? clean(env.SARVAM_TTS_MODEL) : SARVAM_TTS_MODEL;
  try {
    const res = await fetchImpl("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        text,
        target_language_code: lang,
        model,
        speaker: clean(env.SARVAM_TTS_SPEAKER).toLowerCase() || "priya",
        pace: 0.92,
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const b64 = Array.isArray(data.audios) ? data.audios[0] : "";
    if (!b64) return null;
    return { bytes: base64ToBytes(b64), type: "audio/wav" };
  } catch {
    return null;
  }
}

/** Run the provider chain for one line. Returns { bytes, type, provider } or null. */
export async function synthesize(text, languageCode, env, fetchImpl = fetch) {
  for (const provider of ttsOrder(languageCode)) {
    const result =
      provider === "cartesia"
        ? await cartesiaTts(text, languageCode, env, fetchImpl)
        : await sarvamTts(text, languageCode, env, fetchImpl);
    if (result) return { ...result, provider };
  }
  return null;
}

async function handleTts(request, env, cors, fetchImpl) {
  const cartesia = Boolean(clean(env.CARTESIA_API_KEY));
  const sarvam = Boolean(clean(env.SARVAM_API_KEY));
  if (!cartesia && !sarvam) return json({ error: "tts_not_configured" }, 404, cors);
  const payload = await request.json().catch(() => ({}));
  const text = clean(payload.text);
  if (!text) return json({ error: "text_required" }, 400, cors);
  if (text.length > MAX_TTS_CHARS) return json({ error: "text_too_long" }, 413, cors);
  const languageCode = clean(payload.language_code || payload.target_language_code) || "hi-IN";
  const result = await synthesize(text, languageCode, env, fetchImpl);
  if (!result) return json({ error: "tts_unavailable" }, 502, cors);
  return audio(result.bytes, result.type, result.provider, cors);
}

async function handleStt(request, env, cors, fetchImpl) {
  const key = clean(env.SARVAM_API_KEY);
  if (!key) return json({ error: "sarvam_not_configured" }, 404, cors);
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_STT_BYTES) return json({ error: "audio_too_large" }, 413, cors);
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "multipart_required" }, 400, cors);
  }
  // Pin the listening model to saarika whatever the client sent.
  form.set("model", clean(env.SARVAM_STT_MODEL) || SARVAM_STT_MODEL);
  try {
    const upstream = await fetchImpl("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    const body = await upstream.arrayBuffer();
    return new Response(body, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") || "application/json",
        "cache-control": "no-store",
        ...cors,
      },
    });
  } catch {
    return json({ error: "stt_unavailable" }, 502, cors);
  }
}

function config(env) {
  const cartesia = Boolean(clean(env.CARTESIA_API_KEY));
  const sarvam = Boolean(clean(env.SARVAM_API_KEY));
  const chain = (order) => order.filter((p) => (p === "cartesia" ? cartesia : sarvam));
  return {
    stt: sarvam,
    tts: cartesia || sarvam,
    cartesia,
    sarvam,
    providers: {
      tts: chain(["cartesia", "sarvam"]),
      bengaliTts: chain(["sarvam", "cartesia"]),
      stt: sarvam ? ["sarvam"] : [],
    },
  };
}

/** Handle /api/* requests. Returns null for anything that is not an API route. */
export async function handleApi(request, env = {}, fetchImpl = fetch) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  const cors = corsHeaders(request, env);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const path = url.pathname.replace(/\/+$/, "");
  if (path === "/api/health" && request.method === "GET") return json({ ok: true }, 200, cors);
  if (path === "/api/config" && request.method === "GET") return json(config(env), 200, cors);
  if ((path === "/api/tts" || path === "/api/sarvam/tts") && request.method === "POST") {
    return handleTts(request, env, cors, fetchImpl);
  }
  if (path === "/api/sarvam/stt" && request.method === "POST") return handleStt(request, env, cors, fetchImpl);
  return json({ error: "not_found" }, 404, cors);
}

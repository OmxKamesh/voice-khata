export async function onRequestPost(context) {
  const key = String(context.env.SARVAM_API_KEY || "").trim();
  if (!key) return Response.json({ error: "sarvam_not_configured" }, { status: 404 });
  const payload = await context.request.json().catch(() => ({}));
  payload.model = payload.model || String(context.env.SARVAM_TTS_MODEL || "bulbul:v3");
  payload.speaker = payload.speaker || String(context.env.SARVAM_TTS_SPEAKER || "priya").toLowerCase();
  payload.language_code = payload.language_code || "hi-IN";
  payload.pace = payload.pace || 0.92;
  if (payload.enable_preprocessing == null) payload.enable_preprocessing = true;
  if (payload.temperature == null) payload.temperature = 0.55;
  const upstream = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: {
      "api-subscription-key": key,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") || "application/json" },
  });
}

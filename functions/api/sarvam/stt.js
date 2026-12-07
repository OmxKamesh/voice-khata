export async function onRequestPost(context) {
  const key = String(context.env.SARVAM_API_KEY || "").trim();
  if (!key) return Response.json({ error: "sarvam_not_configured" }, { status: 404 });
  const upstream = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: {
      "api-subscription-key": key,
      "content-type": context.request.headers.get("content-type") || "application/octet-stream",
    },
    body: context.request.body,
    duplex: "half",
  });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") || "application/json" },
  });
}

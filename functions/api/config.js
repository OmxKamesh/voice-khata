export function onRequestGet(context) {
  const key = String(context.env.SARVAM_API_KEY || "").trim();
  return Response.json({ sarvam: Boolean(key) });
}

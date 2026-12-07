// Cloudflare Pages Function: every /api/* route goes to the shared voice proxy.
// Secrets (Cloudflare dashboard or `wrangler pages secret put`): CARTESIA_API_KEY, SARVAM_API_KEY.
import { handleApi } from "../../server/voice-api.mjs";

export async function onRequest(context) {
  const response = await handleApi(context.request, context.env);
  return response || new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
}

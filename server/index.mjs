import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, "../dist");
const port = Number(process.env.PORT || 3000);
const sarvamKey = (process.env.SARVAM_API_KEY || "").trim();
const ttsSpeaker = (process.env.SARVAM_TTS_SPEAKER || "priya").trim().toLowerCase();
const ttsModel = (process.env.SARVAM_TTS_MODEL || "bulbul:v3").trim();

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

function send(res, code, body, headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  const type = headers["content-type"] || (typeof body === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8");
  res.writeHead(code, { "content-type": type, "content-length": buf.length, "cache-control": headers["cache-control"] || "no-cache", ...headers, "content-type": type });
  res.end(buf);
}

function readBody(req, limit = 8_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function proxySarvam(req, res, target, extraHeaders) {
  if (!sarvamKey) {
    send(res, 404, { error: "sarvam_not_configured" });
    return;
  }
  const body = await readBody(req);
  const headers = {
    "api-subscription-key": sarvamKey,
    ...extraHeaders,
  };
  if (req.headers["content-type"]) headers["content-type"] = req.headers["content-type"];
  const upstream = await fetch(target, { method: "POST", headers, body });
  const text = await upstream.text();
  send(res, upstream.status, text, { "content-type": upstream.headers.get("content-type") || "application/json" });
}

function serveStatic(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  const requested = decodeURIComponent(url.pathname);
  const safe = path.normalize(requested).replace(/^(\.\.[/\\])+/, "");
  let file = path.join(dist, safe);
  if (!file.startsWith(dist)) {
    send(res, 403, "no");
    return;
  }
  if (requested.endsWith("/")) file = path.join(file, "index.html");
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, "index.html");
  if (!fs.existsSync(file)) {
    send(res, 503, "App is not built. Run npm run build.");
    return;
  }
  const ext = path.extname(file);
  const cache = ext === ".html" || file.endsWith("sw.js") ? "no-cache" : "public, max-age=86400";
  send(res, 200, fs.readFileSync(file), { "content-type": TYPES[ext] || "application/octet-stream", "cache-control": cache });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/api/health") {
      send(res, 200, { ok: true });
      return;
    }
    if (url.pathname === "/api/config") {
      send(res, 200, { sarvam: Boolean(sarvamKey) });
      return;
    }
    if (url.pathname === "/api/sarvam/stt" && req.method === "POST") {
      await proxySarvam(req, res, "https://api.sarvam.ai/speech-to-text");
      return;
    }
    if (url.pathname === "/api/sarvam/tts" && req.method === "POST") {
      if (!sarvamKey) {
        send(res, 404, { error: "sarvam_not_configured" });
        return;
      }
      const raw = await readBody(req, 200_000);
      const payload = JSON.parse(raw.toString("utf8") || "{}");
      payload.model = payload.model || ttsModel;
      payload.speaker = payload.speaker || ttsSpeaker;
      payload.language_code = payload.language_code || "hi-IN";
      payload.pace = payload.pace || 0.92;
      if (payload.enable_preprocessing == null) payload.enable_preprocessing = true;
      if (payload.temperature == null) payload.temperature = 0.55;
      const upstream = await fetch("https://api.sarvam.ai/text-to-speech", {
        method: "POST",
        headers: {
          "api-subscription-key": sarvamKey,
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const text = await upstream.text();
      send(res, upstream.status, text, { "content-type": upstream.headers.get("content-type") || "application/json" });
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      send(res, 404, { error: "not_found" });
      return;
    }
    serveStatic(req, res);
  } catch (error) {
    send(res, 500, { error: error instanceof Error ? error.message : "error" });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Voice Khata listening on http://0.0.0.0:${port}`);
});

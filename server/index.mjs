import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { handleApi } from "./voice-api.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, "../dist");
const port = Number(process.env.PORT || 3000);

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
  res.writeHead(code, { "cache-control": headers["cache-control"] || "no-cache", ...headers, "content-type": type, "content-length": buf.length });
  res.end(buf);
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

/** Turn a Node request into a web Request for the shared voice proxy. */
function toWebRequest(req) {
  const host = req.headers.host || `localhost:${port}`;
  const proto = req.headers["x-forwarded-proto"] || "http";
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) value.forEach((v) => headers.append(name, v));
    else if (value != null) headers.set(name, value);
  }
  const init = { method: req.method, headers };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = Readable.toWeb(req);
    init.duplex = "half";
  }
  return new Request(`${proto}://${host}${req.url || "/"}`, init);
}

async function writeWebResponse(res, response) {
  const headers = {};
  response.headers.forEach((value, name) => {
    headers[name] = value;
  });
  const buf = Buffer.from(await response.arrayBuffer());
  res.writeHead(response.status, { ...headers, "content-length": buf.length });
  res.end(buf);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      const response = await handleApi(toWebRequest(req), process.env);
      await writeWebResponse(res, response);
      return;
    }
    serveStatic(req, res);
  } catch {
    send(res, 500, { error: "server_error" });
  }
});

server.listen(port, "0.0.0.0", () => {
  const keys = [process.env.CARTESIA_API_KEY ? "Cartesia" : null, process.env.SARVAM_API_KEY ? "Sarvam" : null].filter(Boolean);
  console.log(`Voice Khata listening on http://0.0.0.0:${port} (server voice: ${keys.join(" + ") || "none, browser voice"})`);
});

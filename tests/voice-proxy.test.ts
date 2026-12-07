import { describe, expect, it } from "vitest";
import { handleApi, synthesize, ttsOrder } from "../server/voice-api.mjs";

type Call = { url: string; init: RequestInit };

const WAV = new Uint8Array(400).fill(7);

function b64(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}

/** Fake upstream: records calls and answers per provider. */
function fakeFetch(answers: { cartesia?: "ok" | "fail" | "throw"; sarvam?: "ok" | "fail" | "throw"; stt?: unknown }) {
  const calls: Call[] = [];
  const impl = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes("api.cartesia.ai")) {
      if (answers.cartesia === "throw") throw new Error("network");
      if (answers.cartesia !== "ok") return new Response("no", { status: 500 });
      return new Response(WAV, { status: 200, headers: { "content-type": "audio/wav" } });
    }
    if (url.includes("/text-to-speech")) {
      if (answers.sarvam === "throw") throw new Error("network");
      if (answers.sarvam !== "ok") return new Response("no", { status: 503 });
      return Response.json({ audios: [b64(WAV)] });
    }
    if (url.includes("/speech-to-text")) return Response.json(answers.stt ?? { transcript: "haan", language_code: "hi-IN" });
    return new Response("unexpected", { status: 599 });
  };
  return { impl: impl as unknown as typeof fetch, calls };
}

const BOTH = { CARTESIA_API_KEY: "cartesia-test", SARVAM_API_KEY: "sarvam-test" };

function ttsRequest(text: string, language_code: string, origin?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (origin) headers.origin = origin;
  return new Request("https://proxy.example/api/tts", { method: "POST", headers, body: JSON.stringify({ text, language_code }) });
}

function providers(calls: Call[]) {
  return calls.map((c) => (c.url.includes("cartesia") ? "cartesia" : c.url.includes("text-to-speech") ? "sarvam" : "stt"));
}

describe("speech-out order", () => {
  it("Hindi and English try Cartesia first, Bengali tries Sarvam first", () => {
    expect(ttsOrder("hi-IN")).toEqual(["cartesia", "sarvam"]);
    expect(ttsOrder("en-IN")).toEqual(["cartesia", "sarvam"]);
    expect(ttsOrder("bn-IN")).toEqual(["sarvam", "cartesia"]);
  });

  it("Hindi: Cartesia sonic-3 answers, Sarvam is not called", async () => {
    const f = fakeFetch({ cartesia: "ok", sarvam: "ok" });
    const res = await handleApi(ttsRequest("Ramesh ji ka chaar hazaar baaki hai", "hi-IN"), BOTH, f.impl);
    expect(res?.status).toBe(200);
    expect(res?.headers.get("x-voice-provider")).toBe("cartesia");
    expect(res?.headers.get("content-type")).toContain("audio/");
    expect((await res!.arrayBuffer()).byteLength).toBe(WAV.length);
    expect(providers(f.calls)).toEqual(["cartesia"]);
    const body = JSON.parse(String(f.calls[0].init.body));
    expect(body.model_id).toBe("sonic-3");
    expect(body.language).toBe("hi");
    expect((f.calls[0].init.headers as Record<string, string>)["cartesia-version"]).toBe("2026-08-14");
  });

  it("Hindi: Cartesia fails, falls back to Sarvam bulbul:v3 and decodes its base64 audio", async () => {
    const f = fakeFetch({ cartesia: "fail", sarvam: "ok" });
    const res = await handleApi(ttsRequest("Namaste", "hi-IN"), BOTH, f.impl);
    expect(res?.status).toBe(200);
    expect(res?.headers.get("x-voice-provider")).toBe("sarvam");
    expect(new Uint8Array(await res!.arrayBuffer())).toEqual(WAV);
    expect(providers(f.calls)).toEqual(["cartesia", "sarvam"]);
    const body = JSON.parse(String(f.calls[1].init.body));
    expect(body.model).toBe("bulbul:v3");
    expect(body.target_language_code).toBe("hi-IN");
  });

  it("Hindi: Cartesia throws (network), still falls back to Sarvam", async () => {
    const f = fakeFetch({ cartesia: "throw", sarvam: "ok" });
    const res = await handleApi(ttsRequest("Namaste", "hi-IN"), BOTH, f.impl);
    expect(res?.headers.get("x-voice-provider")).toBe("sarvam");
  });

  it("both providers fail: 502 so the browser voice speaks", async () => {
    const f = fakeFetch({ cartesia: "fail", sarvam: "fail" });
    const res = await handleApi(ttsRequest("Namaste", "hi-IN"), BOTH, f.impl);
    expect(res?.status).toBe(502);
    expect(providers(f.calls)).toEqual(["cartesia", "sarvam"]);
  });

  it("Bengali: Sarvam first, Cartesia not called when Sarvam answers", async () => {
    const f = fakeFetch({ cartesia: "ok", sarvam: "ok" });
    const res = await handleApi(ttsRequest("নমস্কার", "bn-IN"), BOTH, f.impl);
    expect(res?.headers.get("x-voice-provider")).toBe("sarvam");
    expect(providers(f.calls)).toEqual(["sarvam"]);
  });

  it("Bengali: Sarvam fails, Cartesia is the fallback", async () => {
    const f = fakeFetch({ cartesia: "ok", sarvam: "fail" });
    const res = await handleApi(ttsRequest("নমস্কার", "bn-IN"), BOTH, f.impl);
    expect(res?.headers.get("x-voice-provider")).toBe("cartesia");
    expect(providers(f.calls)).toEqual(["sarvam", "cartesia"]);
    expect(JSON.parse(String(f.calls[1].init.body)).language).toBe("bn");
  });

  it("only a Cartesia key: Bengali still gets Cartesia", async () => {
    const f = fakeFetch({ cartesia: "ok" });
    const result = await synthesize("নমস্কার", "bn-IN", { CARTESIA_API_KEY: "x" }, f.impl);
    expect(result?.provider).toBe("cartesia");
    expect(providers(f.calls)).toEqual(["cartesia"]);
  });

  it("no keys: 404, provider not contacted", async () => {
    const f = fakeFetch({});
    const res = await handleApi(ttsRequest("Namaste", "hi-IN"), {}, f.impl);
    expect(res?.status).toBe(404);
    expect(f.calls).toHaveLength(0);
  });

  it("bulbul:v2 in the environment is ignored in favour of v3", async () => {
    const f = fakeFetch({ sarvam: "ok" });
    await synthesize("Namaste", "hi-IN", { SARVAM_API_KEY: "x", SARVAM_TTS_MODEL: "bulbul:v2" }, f.impl);
    expect(JSON.parse(String(f.calls[0].init.body)).model).toBe("bulbul:v3");
  });
});

describe("speech-in", () => {
  it("forwards audio to Sarvam with model saarika:v2.5 even if the client asked for another model", async () => {
    const f = fakeFetch({});
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(50)], { type: "audio/webm" }), "speech.webm");
    form.append("model", "saaras:v4");
    form.append("language_code", "unknown");
    const req = new Request("https://proxy.example/api/sarvam/stt", { method: "POST", body: form });
    const res = await handleApi(req, BOTH, f.impl);
    expect(res?.status).toBe(200);
    expect(await res!.json()).toEqual({ transcript: "haan", language_code: "hi-IN" });
    const sent = f.calls[0].init.body as FormData;
    expect(sent.get("model")).toBe("saarika:v2.5");
    expect(sent.get("language_code")).toBe("unknown");
    expect((f.calls[0].init.headers as Record<string, string>)["api-subscription-key"]).toBe("sarvam-test");
  });

  it("no Sarvam key: 404 so the browser listener takes over", async () => {
    const f = fakeFetch({});
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(5)]), "speech.webm");
    const res = await handleApi(new Request("https://proxy.example/api/sarvam/stt", { method: "POST", body: form }), { CARTESIA_API_KEY: "x" }, f.impl);
    expect(res?.status).toBe(404);
  });
});

describe("config and CORS", () => {
  it("reports listening and speaking separately and never returns a key", async () => {
    const res = await handleApi(new Request("https://proxy.example/api/config"), { CARTESIA_API_KEY: "secret-c" });
    const text = await res!.text();
    expect(JSON.parse(text)).toMatchObject({ stt: false, tts: true, cartesia: true, sarvam: false });
    expect(text).not.toContain("secret-c");
  });

  it("allows the GitHub Pages origin and ignores unknown origins", async () => {
    const ok = await handleApi(ttsRequest("Namaste", "hi-IN", "https://omxkamesh.github.io"), BOTH, fakeFetch({ cartesia: "ok" }).impl);
    expect(ok?.headers.get("access-control-allow-origin")).toBe("https://omxkamesh.github.io");
    expect(ok?.headers.get("access-control-expose-headers")).toBe("x-voice-provider");
    const bad = await handleApi(ttsRequest("Namaste", "hi-IN", "https://evil.example"), BOTH, fakeFetch({ cartesia: "ok" }).impl);
    expect(bad?.headers.get("access-control-allow-origin")).toBeNull();
    const preflight = await handleApi(
      new Request("https://proxy.example/api/tts", { method: "OPTIONS", headers: { origin: "https://omxkamesh.github.io" } }),
      BOTH,
    );
    expect(preflight?.status).toBe(204);
  });
});

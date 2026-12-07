export const CARTESIA_VERSION: string;
export const CARTESIA_MODEL: string;
export const CARTESIA_DEFAULT_VOICE_ID: string;
export const SARVAM_TTS_MODEL: string;
export const SARVAM_STT_MODEL: string;
export type VoiceEnv = Record<string, string | undefined>;
export function ttsOrder(languageCode: string): Array<"cartesia" | "sarvam">;
export function synthesize(
  text: string,
  languageCode: string,
  env: VoiceEnv,
  fetchImpl?: typeof fetch,
): Promise<{ bytes: ArrayBuffer | Uint8Array; type: string; provider: "cartesia" | "sarvam" } | null>;
export function handleApi(request: Request, env?: VoiceEnv, fetchImpl?: typeof fetch): Promise<Response | null>;

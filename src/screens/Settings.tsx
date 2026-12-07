import { t } from "../i18n";
import type { Lang } from "../types";

const LANGS: { id: Lang; label: string }[] = [
  { id: "hi-IN", label: "हिन्दी" },
  { id: "bn-IN", label: "বাংলা" },
  { id: "en-IN", label: "English" },
];

export function Settings({
  lang,
  langMode,
  speakOn,
  canReplay,
  onLangMode,
  onSpeakOn,
  onReplay,
  shop,
  typed,
  sarvamReady,
  preferSarvam,
  onShop,
  onLang,
  onTyped,
  onSarvam,
  onDemo,
  onClear,
  onPlayDemo,
  onInterview,
}: {
  lang: Lang;
  langMode: Lang | "auto";
  speakOn: boolean;
  canReplay: boolean;
  onLangMode: (mode: Lang | "auto") => void;
  onSpeakOn: (on: boolean) => void;
  onReplay: () => void;
  shop: string;
  typed: boolean;
  sarvamReady: boolean;
  preferSarvam: boolean;
  onShop: (value: string) => void;
  onLang?: (lang: Lang) => void;
  onTyped: (on: boolean) => void;
  onSarvam: (on: boolean) => void;
  onDemo: () => void;
  onClear: () => void;
  onPlayDemo?: () => void;
  onInterview?: () => void;
}) {
  return (
    <section className="screen">
      <header className="top">
        <h1>{t(lang, "settings")}</h1>
      </header>
      <label className="field">
        {t(lang, "shop")}
        <input value={shop} onChange={(event) => onShop(event.target.value)} data-testid="shop-name" />
      </label>
      <p className="section-label">{t(lang, "language")}</p>
      <div className="chips chips-4">
        <button
          type="button"
          className={langMode === "auto" ? "chip on" : "chip"}
          aria-pressed={langMode === "auto"}
          data-testid="lang-auto"
          onClick={() => onLangMode("auto")}
        >
          {t(lang, "auto")}
        </button>
        {LANGS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={langMode === item.id ? "chip on" : "chip"}
            aria-pressed={langMode === item.id}
            onClick={() => {
              onLangMode(item.id);
              onLang?.(item.id);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {langMode === "auto" ? <p className="hint">{t(lang, "autoHelp")}</p> : null}

      <button
        type="button"
        className={speakOn ? "toggle on" : "toggle"}
        aria-pressed={speakOn}
        data-testid="speak-toggle"
        onClick={() => onSpeakOn(!speakOn)}
      >
        <span>
          <strong>{t(lang, "voiceOn")}</strong>
          <small>{t(lang, "voiceOnHelp")}</small>
        </span>
        <i />
      </button>

      <button type="button" className="btn ghost wide" data-testid="replay" disabled={!canReplay} onClick={onReplay}>
        ↻ {t(lang, "replay")}
      </button>

      <button
        type="button"
        className={typed ? "toggle on" : "toggle"}
        aria-pressed={typed}
        data-testid="typed-toggle"
        onClick={() => onTyped(!typed)}
      >
        <span>
          <strong>{t(lang, "typed")}</strong>
          <small>{t(lang, "typedHelp")}</small>
        </span>
        <i />
      </button>

      <button
        type="button"
        className={preferSarvam && sarvamReady ? "toggle on" : "toggle"}
        aria-pressed={preferSarvam && sarvamReady}
        disabled={!sarvamReady}
        onClick={() => onSarvam(!preferSarvam)}
      >
        <span>
          <strong>{t(lang, "sarvam")}</strong>
          <small>{sarvamReady ? t(lang, "sarvamOn") : t(lang, "sarvamOff")}</small>
        </span>
        <i />
      </button>

      <button type="button" className="btn solid wide" data-testid="demo-seed" onClick={onDemo}>
        {t(lang, "demo")}
      </button>
      <p className="hint">{t(lang, "demoHint")}</p>
      <button type="button" className="btn solid wide" data-testid="demo-play-settings" onClick={onPlayDemo}>
        {lang === "en-IN" ? "Play the 60-second demo" : "60 second demo chalao"}
      </button>
      <button type="button" className="btn ghost wide" data-testid="settings-interview" onClick={onInterview}>
        {lang === "en-IN" ? "Set up the shop by voice" : "Awaaz se khata set karo"}
      </button>
      <button type="button" className="btn danger wide" data-testid="clear-data" onClick={onClear}>
        {t(lang, "clear")}
      </button>
      <p className="about">
        Voice Khata keeps the ledger in this phone. It listens with Sarvam and speaks with Cartesia or Sarvam through
        its own server, so no key is in the browser. Without the server, the browser's Web Speech API listens and speaks.
      </p>
    </section>
  );
}

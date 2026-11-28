import { t } from "../i18n";
import type { Lang } from "../types";

const LANGS: { id: Lang; label: string }[] = [
  { id: "hi-IN", label: "हिन्दी" },
  { id: "bn-IN", label: "বাংলা" },
  { id: "en-IN", label: "English" },
];

export function Settings({
  lang,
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
}: {
  lang: Lang;
  shop: string;
  typed: boolean;
  sarvamReady: boolean;
  preferSarvam: boolean;
  onShop: (value: string) => void;
  onLang: (lang: Lang) => void;
  onTyped: (on: boolean) => void;
  onSarvam: (on: boolean) => void;
  onDemo: () => void;
  onClear: () => void;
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
      <div className="chips">
        {LANGS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={lang === item.id ? "chip on" : "chip"}
            aria-pressed={lang === item.id}
            onClick={() => onLang(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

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
      <button type="button" className="btn danger wide" data-testid="clear-data" onClick={onClear}>
        {t(lang, "clear")}
      </button>
      <p className="about">
        Voice Khata keeps the ledger in this phone. Web Speech API listens and speaks with no API key. Sarvam AI is
        optional and stays on the server.
      </p>
    </section>
  );
}

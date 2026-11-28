import { t, type StringKey } from "../i18n";
import type { Lang } from "../types";

export type ScreenId = "home" | "khata" | "stock" | "briefing" | "settings";

const TABS: { id: ScreenId; key: StringKey; icon: string }[] = [
  { id: "home", key: "home", icon: "⌂" },
  { id: "khata", key: "khata", icon: "☰" },
  { id: "stock", key: "stock", icon: "▣" },
  { id: "briefing", key: "briefing", icon: "☀" },
  { id: "settings", key: "settings", icon: "⚙" },
];

export function TabBar({ lang, screen, onChange }: { lang: Lang; screen: ScreenId; onChange: (id: ScreenId) => void }) {
  return (
    <nav className="tabs" aria-label="Screens">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={screen === tab.id ? "tab on" : "tab"}
          aria-current={screen === tab.id ? "page" : undefined}
          data-testid={`nav-${tab.id}`}
          onClick={() => onChange(tab.id)}
        >
          <span aria-hidden="true">{tab.icon}</span>
          {t(lang, tab.key)}
        </button>
      ))}
    </nav>
  );
}

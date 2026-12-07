import { stockSpeech } from "../copy";
import { t } from "../i18n";
import { formatQty } from "../money";
import { lastMoves } from "../stats";
import { formatDay } from "../time";
import type { Lang, Snapshot } from "../types";

export function Stock({ lang, snap, onSpeak }: { lang: Lang; snap: Snapshot; onSpeak: (text: string) => void }) {
  if (!snap.items.length) return <section className="screen"><p className="empty">{t(lang, "emptyStock")}</p></section>;
  const names = new Map(snap.items.map((item) => [item.id, item.name]));
  const moves = snap.moves.filter((move) => !move.undone).sort((a, b) => b.createdAt - a.createdAt).slice(0, 8);
  return (
    <section className="screen">
      <header className="top">
        <h1>{t(lang, "stock")}</h1>
      </header>
      <ul className="list" data-testid="stock-list">
        {snap.items
          .slice()
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((item) => {
            const low = item.qty <= item.lowAt;
            const { lastIn, lastOut } = lastMoves(item.id, snap.moves);
            const packs = Object.entries(item.perUnit ?? {});
            return (
              <li key={item.id}>
                <button type="button" className="row-btn" onClick={() => onSpeak(stockSpeech(item, lang))}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>
                      {lastIn ? `${t(lang, "lastIn")} ${formatDay(lastIn, lang)}` : ""}
                      {lastIn && lastOut ? " · " : ""}
                      {lastOut ? `${t(lang, "lastOut")} ${formatDay(lastOut, lang)}` : ""}
                      {packs.length ? ` · 1 ${packs[0][0]} = ${packs[0][1]} ${item.unit}` : ""}
                    </small>
                  </div>
                  <b className={low ? "debt" : ""}>
                    {formatQty(item.qty)} {item.unit}
                    {low ? <em className="low-tag">{t(lang, "low")}</em> : null}
                  </b>
                </button>
              </li>
            );
          })}
      </ul>
      {moves.length ? (
        <>
          <h2 className="section-label">{t(lang, "recent")}</h2>
          <ul className="list">
            {moves.map((move) => (
              <li key={move.id}>
                <div>
                  <strong>{names.get(move.itemId)}</strong>
                  <small>
                    {move.direction === "in" ? t(lang, "in") : t(lang, "out")} · {formatDay(move.createdAt, lang)}
                  </small>
                </div>
                <b>
                  {move.direction === "in" ? "+" : "−"}
                  {formatQty(move.qty)} {move.unit}
                </b>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

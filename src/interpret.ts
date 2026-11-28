import { matchByName } from "./parser/match";
import { parseUtterance, type ParseResult } from "./parser/parse";
import type { Snapshot } from "./types";
import { normalize, tokenize } from "./parser/normalize";
import { findAmounts } from "./parser/numbers";
import { customerBalance } from "./stats";

export type MoneyDraft = {
  kind: "udhaar" | "payment";
  customerId?: string;
  customerName: string;
  isNew: boolean;
  amount: number;
  note?: string;
  transcript: string;
};

export type StockDraft = {
  kind: "stock_in" | "stock_out";
  itemId?: string;
  itemName: string;
  isNew: boolean;
  qty: number;
  unit: string;
  /** qty in the item's base unit, e.g. 10 carton -> 240 packet. */
  baseQty: number;
  baseUnit: string;
  /** A new pack size the owner just told us, saved on the item with this entry. */
  perUnit?: { unit: string; per: number };
  transcript: string;
};

export type UndoDraft = {
  kind: "undo";
  target: "entry" | "move";
  id: string;
  summary: string;
  transcript: string;
};

export type CorrectDraft = {
  kind: "correct";
  /** "entry" = a money entry, "move" = a stock move. */
  target?: "entry" | "move";
  /** Id of the entry or move being corrected. */
  entryId: string;
  /** Customer name, or item name for a stock move. */
  customerName: string;
  from: number;
  to: number;
  unit?: string;
  transcript: string;
};

export type Draft = MoneyDraft | StockDraft | UndoDraft | CorrectDraft;

export type Interpretation =
  | { type: "yes" }
  | { type: "no" }
  | { type: "low_confidence"; heard: string }
  | { type: "need"; missing: string[]; heard: string }
  | {
      type: "pick-customer";
      purpose: "entry" | "correct";
      amount: number;
      kind: "udhaar" | "payment";
      note?: string;
      transcript: string;
      options: { id: string; name: string }[];
    }
  | { type: "pick-balance"; options: { id: string; name: string }[] }
  | { type: "confirm"; draft: Draft }
  | { type: "need-pack"; draft: StockDraft; unit: string; baseUnit: string }
  | { type: "guesses"; heard: string; options: Draft[] }
  | { type: "query_top" }
  | { type: "query_dues" }
  | { type: "query_balance"; customerId: string; name: string }
  | { type: "unknown_customer"; name: string }
  | { type: "briefing" }
  | { type: "nothing_to_undo" }
  | { type: "nothing_to_correct" };

export function interpret(transcript: string, snap: Snapshot): Interpretation {
  const parsed = parseUtterance(transcript);
  return fromParse(parsed, snap);
}

export function fromParse(parsed: ParseResult, snap: Snapshot): Interpretation {
  switch (parsed.intent) {
    case "yes":
      return { type: "yes" };
    case "no":
      return { type: "no" };
    case "briefing":
      return { type: "briefing" };
    case "query_top":
      return { type: "query_top" };
    case "query_dues":
      return { type: "query_dues" };
    case "query_balance":
      return balanceQuery(parsed, snap);
    case "undo":
      return undoDraft(parsed, snap);
    case "correct":
      return correctDraft(parsed, snap);
    case "udhaar":
    case "payment":
      return moneyDraft(parsed, snap);
    case "stock_in":
    case "stock_out":
      return stockDraft(parsed, snap);
    default:
      return { type: "low_confidence", heard: parsed.transcript };
  }
}

function moneyDraft(parsed: ParseResult, snap: Snapshot): Interpretation {
  if (parsed.missing.length || parsed.amount === undefined || !parsed.name) {
    return { type: "need", missing: parsed.missing.length ? parsed.missing : ["amount"], heard: parsed.transcript };
  }
  const match = matchByName(parsed.name, snap.customers);
  if (match.type === "many") {
    return {
      type: "pick-customer",
      purpose: "entry",
      amount: parsed.amount,
      kind: parsed.intent as "udhaar" | "payment",
      note: parsed.note,
      transcript: parsed.transcript,
      options: match.options,
    };
  }
  const draft: MoneyDraft = {
    kind: parsed.intent as "udhaar" | "payment",
    customerName: match.type === "one" ? match.name : parsed.name,
    customerId: match.type === "one" ? match.id : undefined,
    isNew: match.type !== "one",
    amount: parsed.amount,
    note: parsed.note,
    transcript: parsed.transcript,
  };
  return { type: "confirm", draft };
}

function stockDraft(parsed: ParseResult, snap: Snapshot): Interpretation {
  if (!parsed.item || parsed.qty === undefined) {
    return { type: "need", missing: parsed.missing.length ? parsed.missing : ["qty"], heard: parsed.transcript };
  }
  const match = matchByName(parsed.item, snap.items);
  if (match.type === "many") {
    return { type: "low_confidence", heard: parsed.transcript };
  }
  const existing = match.type === "one" ? snap.items.find((item) => item.id === match.id) : undefined;
  const unit = parsed.unit || existing?.unit || "piece";
  const draft: StockDraft = {
    kind: parsed.intent as "stock_in" | "stock_out",
    itemName: existing ? existing.name : parsed.item,
    itemId: existing?.id,
    isNew: !existing,
    qty: parsed.qty,
    unit,
    baseQty: parsed.qty,
    baseUnit: existing?.unit ?? unit,
    transcript: parsed.transcript,
  };
  if (existing && unit !== existing.unit) {
    const per = existing.perUnit?.[unit];
    if (!per) return { type: "need-pack", draft, unit, baseUnit: existing.unit };
    draft.baseQty = Math.round(parsed.qty * per * 100) / 100;
  }
  return { type: "confirm", draft };
}

/** The owner answered "1 carton mein kitne packet?". */
export function withPackSize(draft: StockDraft, per: number): StockDraft {
  return { ...draft, perUnit: { unit: draft.unit, per }, baseQty: Math.round(draft.qty * per * 100) / 100 };
}

function balanceQuery(parsed: ParseResult, snap: Snapshot): Interpretation {
  if (!parsed.name) return { type: "need", missing: ["customer"], heard: parsed.transcript };
  const match = matchByName(parsed.name, snap.customers);
  if (match.type === "many") return { type: "pick-balance", options: match.options };
  if (match.type === "none") return { type: "unknown_customer", name: parsed.name };
  return { type: "query_balance", customerId: match.id, name: match.name };
}

function undoDraft(parsed: ParseResult, snap: Snapshot): Interpretation {
  const entry = latest(snap.entries.filter((row) => !row.undone));
  const move = latest(snap.moves.filter((row) => !row.undone));
  if (!entry && !move) return { type: "nothing_to_undo" };
  const useMove = move && (!entry || move.createdAt > entry.createdAt);
  if (useMove && move) {
    const item = snap.items.find((row) => row.id === move.itemId);
    const summary = `${item?.name ?? "Item"} ${move.qty} ${move.unit} ${move.direction === "in" ? "in" : "out"}`;
    return { type: "confirm", draft: { kind: "undo", target: "move", id: move.id, summary, transcript: parsed.transcript } };
  }
  if (!entry) return { type: "nothing_to_undo" };
  const customer = snap.customers.find((row) => row.id === entry.customerId);
  const summary = `${customer?.name ?? "Customer"} ${entry.amount} ${entry.kind}`;
  return { type: "confirm", draft: { kind: "undo", target: "entry", id: entry.id, summary, transcript: parsed.transcript } };
}

function correctDraft(parsed: ParseResult, snap: Snapshot): Interpretation {
  if (parsed.amount === undefined) return { type: "need", missing: ["amount"], heard: parsed.transcript };
  let pool = snap.entries.filter((row) => !row.undone);
  if (parsed.name) {
    const match = matchByName(parsed.name, snap.customers);
    if (match.type === "many") {
      return {
        type: "pick-customer",
        purpose: "correct",
        amount: parsed.amount,
        kind: "udhaar",
        transcript: parsed.transcript,
        options: match.options,
      };
    }
    if (match.type === "none") return { type: "nothing_to_correct" };
    pool = pool.filter((row) => row.customerId === match.id);
  } else {
    // "Galat hai, 350 kar do" fixes whatever was saved last: money or stock.
    const move = latest(snap.moves.filter((row) => !row.undone));
    const entry = latest(pool);
    if (move && (!entry || move.createdAt > entry.createdAt)) {
      const item = snap.items.find((row) => row.id === move.itemId);
      return {
        type: "confirm",
        draft: {
          kind: "correct",
          target: "move",
          entryId: move.id,
          customerName: item?.name ?? "Item",
          from: move.qty,
          to: parsed.amount,
          unit: move.unit,
          transcript: parsed.transcript,
        },
      };
    }
  }
  const entry = latest(pool);
  if (!entry) return { type: "nothing_to_correct" };
  const customer = snap.customers.find((row) => row.id === entry.customerId);
  return {
    type: "confirm",
    draft: {
      kind: "correct",
      target: "entry",
      entryId: entry.id,
      customerName: customer?.name ?? parsed.name ?? "Customer",
      from: entry.amount,
      to: parsed.amount,
      transcript: parsed.transcript,
    },
  };
}

/**
 * Two short guesses for a line the parser could not place, e.g. "Ramesh 450"
 * -> udhaar or payment. Never invents a name or an amount that was not heard.
 */
export function guessesFor(transcript: string, snap: Snapshot): Draft[] {
  const tokens = tokenize(normalize(transcript));
  const spans = findAmounts(tokens);
  if (spans.length !== 1) return [];
  const value = spans[0].value;
  const words = tokens.filter((_, i) => i < spans[0].start || i >= spans[0].end).filter((t) => /^[a-z][a-z-]{1,}$/.test(t));
  for (const word of words) {
    const item = matchByName(word, snap.items);
    if (item.type === "one") {
      const row = snap.items.find((it) => it.id === item.id);
      const unit = row?.unit ?? "piece";
      const base = { itemId: item.id, itemName: item.name, isNew: false, qty: value, unit, baseQty: value, baseUnit: unit, transcript };
      return [
        { kind: "stock_out", ...base },
        { kind: "stock_in", ...base },
      ];
    }
  }
  for (const word of words) {
    const person = matchByName(word, snap.customers);
    if (person.type === "one") {
      const base = { customerId: person.id, customerName: person.name, isNew: false, amount: value, transcript };
      return [
        { kind: "udhaar", ...base },
        { kind: "payment", ...base },
      ];
    }
  }
  return [];
}

export type ConfirmAnswer = { type: "yes" } | { type: "no" } | { type: "change"; value: number } | { type: "other" };

/** While a confirmation is open, only yes, no or a corrected number count. Anything else is ignored (barge-in). */
export function confirmAnswer(text: string): ConfirmAnswer {
  const parsed = parseUtterance(text);
  if (parsed.intent === "yes") return { type: "yes" };
  const tokens = tokenize(parsed.normalized);
  const saysNo = tokens.some((t) => t === "nahi" || t === "no" || t === "na" || t === "galat" || t === "wrong");
  if (parsed.amounts.length && (saysNo || parsed.intent === "correct" || tokens.length <= 3)) {
    return { type: "change", value: parsed.amounts[parsed.amounts.length - 1] };
  }
  if (parsed.intent === "no" || saysNo) return { type: "no" };
  if (/\b(haan|theek|sahi|yes|ok|okay)\b/.test(parsed.normalized) && !saysNo) return { type: "yes" };
  return { type: "other" };
}

/** Apply a spoken correction ("nahi, 500") to the open draft. */
export function changeDraft(draft: Draft, value: number): Draft {
  if (draft.kind === "udhaar" || draft.kind === "payment") return { ...draft, amount: value };
  if (draft.kind === "stock_in" || draft.kind === "stock_out") {
    const ratio = draft.qty ? draft.baseQty / draft.qty : 1;
    return { ...draft, qty: value, baseQty: Math.round(value * ratio * 100) / 100 };
  }
  if (draft.kind === "correct") return { ...draft, to: value };
  return draft;
}

function latest<T extends { createdAt: number }>(rows: T[]): T | undefined {
  return [...rows].sort((a, b) => b.createdAt - a.createdAt)[0];
}

export function balanceFor(customerId: string, snap: Snapshot): number {
  return customerBalance(customerId, snap.entries);
}

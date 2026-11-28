import { matchByName } from "./parser/match";
import { parseUtterance, type ParseResult } from "./parser/parse";
import type { Snapshot } from "./types";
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
  entryId: string;
  customerName: string;
  from: number;
  to: number;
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
  const draft: StockDraft = {
    kind: parsed.intent as "stock_in" | "stock_out",
    itemName: match.type === "one" ? match.name : parsed.item,
    itemId: match.type === "one" ? match.id : undefined,
    isNew: match.type !== "one",
    qty: parsed.qty,
    unit: parsed.unit || (match.type === "one" ? snap.items.find((item) => item.id === match.id)?.unit ?? "piece" : "piece"),
    transcript: parsed.transcript,
  };
  return { type: "confirm", draft };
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
  }
  const entry = latest(pool);
  if (!entry) return { type: "nothing_to_correct" };
  const customer = snap.customers.find((row) => row.id === entry.customerId);
  return {
    type: "confirm",
    draft: {
      kind: "correct",
      entryId: entry.id,
      customerName: customer?.name ?? parsed.name ?? "Customer",
      from: entry.amount,
      to: parsed.amount,
      transcript: parsed.transcript,
    },
  };
}

function latest<T extends { createdAt: number }>(rows: T[]): T | undefined {
  return [...rows].sort((a, b) => b.createdAt - a.createdAt)[0];
}

export function balanceFor(customerId: string, snap: Snapshot): number {
  return customerBalance(customerId, snap.entries);
}

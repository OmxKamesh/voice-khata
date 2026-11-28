export type Lang = "hi-IN" | "bn-IN" | "en-IN";

export type Customer = {
  id: string;
  name: string;
  createdAt: number;
  /** Language the customer was first spoken about in; used for their WhatsApp reminder. */
  lang?: Lang;
};

export type EntryKind = "udhaar" | "payment";

export type LedgerEntry = {
  id: string;
  customerId: string;
  kind: EntryKind;
  amount: number;
  note?: string;
  transcript: string;
  createdAt: number;
  undone: boolean;
};

export type StockItem = {
  id: string;
  name: string;
  unit: string;
  qty: number;
  lowAt: number;
  createdAt: number;
  /** How many base units are in a bigger unit, e.g. { carton: 24 } when the base unit is packet. */
  perUnit?: Record<string, number>;
};

export type StockMove = {
  id: string;
  itemId: string;
  direction: "in" | "out";
  qty: number;
  unit: string;
  /** qty converted to the item's base unit (10 carton -> 240 packet). Missing on older rows = qty. */
  baseQty?: number;
  transcript: string;
  createdAt: number;
  undone: boolean;
};

/** A voice note recorded while speech-to-text had no network. Transcribed and confirmed later. */
export type VoiceNote = {
  id: string;
  blob: Blob;
  lang: Lang;
  createdAt: number;
};

export type Snapshot = {
  customers: Customer[];
  entries: LedgerEntry[];
  items: StockItem[];
  moves: StockMove[];
  shopName: string;
  lang: Lang;
};

export const EMPTY_SNAPSHOT: Snapshot = {
  customers: [],
  entries: [],
  items: [],
  moves: [],
  shopName: "Lakshmi Kirana",
  lang: "hi-IN",
};

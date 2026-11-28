export type Lang = "hi-IN" | "bn-IN" | "en-IN";

export type Customer = {
  id: string;
  name: string;
  createdAt: number;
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
};

export type StockMove = {
  id: string;
  itemId: string;
  direction: "in" | "out";
  qty: number;
  unit: string;
  transcript: string;
  createdAt: number;
  undone: boolean;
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

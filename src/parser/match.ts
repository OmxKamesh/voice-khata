export type Named = { id: string; name: string };

export type NameMatch =
  | { type: "none" }
  | { type: "one"; id: string; name: string }
  | { type: "many"; options: Named[] };

const HONORIFIC = new Set(["ji", "bhai", "ben", "didi", "da", "di"]);

export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/-/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !HONORIFIC.has(w))
    .join(" ")
    .trim();
}

export function matchByName(spoken: string, rows: Named[]): NameMatch {
  const key = nameKey(spoken);
  if (!key) return { type: "none" };

  const exact = rows.filter((row) => nameKey(row.name) === key);
  if (exact.length === 1) return { type: "one", id: exact[0].id, name: exact[0].name };
  if (exact.length > 1) return { type: "many", options: exact };

  if (key.length < 3) return { type: "none" };

  const partial = rows.filter((row) => {
    const rowKey = nameKey(row.name);
    return rowKey.startsWith(key) || key.startsWith(rowKey);
  });
  if (partial.length === 1) return { type: "one", id: partial[0].id, name: partial[0].name };
  if (partial.length > 1) return { type: "many", options: partial };
  return { type: "none" };
}

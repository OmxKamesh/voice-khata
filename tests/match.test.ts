import { describe, expect, it } from "vitest";
import { matchByName } from "../src/parser/match";

const rows = [
  { id: "1", name: "Ramesh Gupta" },
  { id: "2", name: "Ramesh Yadav" },
  { id: "3", name: "Sharma ji" },
  { id: "4", name: "Bablu" },
];

describe("customer name matching", () => {
  it("treats a shared first name as ambiguous", () => {
    const match = matchByName("Ramesh", rows);
    expect(match.type).toBe("many");
    if (match.type === "many") expect(match.options.map((o) => o.id).sort()).toEqual(["1", "2"]);
  });

  it("picks the full name when it is spoken", () => {
    const match = matchByName("Ramesh Gupta", rows);
    expect(match).toEqual({ type: "one", id: "1", name: "Ramesh Gupta" });
  });

  it("ignores ji when matching", () => {
    expect(matchByName("Sharma", rows)).toEqual({ type: "one", id: "3", name: "Sharma ji" });
  });

  it("returns none for a new customer", () => {
    expect(matchByName("Suneet", rows).type).toBe("none");
  });

  it("accepts a unique prefix", () => {
    expect(matchByName("Babl", rows)).toEqual({ type: "one", id: "4", name: "Bablu" });
  });
});

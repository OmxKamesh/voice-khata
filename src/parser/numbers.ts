import { normalize, tokenize } from "./normalize";

/** Small Hindi / Bengali / English number words, after normalize(). */
export const SMALL: Record<string, number> = {
  shunya: 0,
  zero: 0,
  ek: 1,
  one: 1,
  dui: 2,
  do: 2,
  two: 2,
  teen: 3,
  tin: 3,
  three: 3,
  char: 4,
  four: 4,
  paanch: 5,
  five: 5,
  chhe: 6,
  chhah: 6,
  che: 6,
  chhoy: 6,
  six: 6,
  saat: 7,
  sat: 7,
  seven: 7,
  aath: 8,
  aat: 8,
  eight: 8,
  nau: 9,
  nine: 9,
  noy: 9,
  das: 10,
  ten: 10,
  dosh: 10,
  gyarah: 11,
  eleven: 11,
  barah: 12,
  twelve: 12,
  terah: 13,
  thirteen: 13,
  chaudah: 14,
  fourteen: 14,
  pandrah: 15,
  fifteen: 15,
  solah: 16,
  sixteen: 16,
  satrah: 17,
  seventeen: 17,
  atharah: 18,
  eighteen: 18,
  unnis: 19,
  nineteen: 19,
  bees: 20,
  twenty: 20,
  kuri: 20,
  pachees: 25,
  tees: 30,
  thirty: 30,
  chalis: 40,
  forty: 40,
  pachaas: 50,
  fifty: 50,
  saath: 60,
  sixty: 60,
  sattar: 70,
  seventy: 70,
  assi: 80,
  eighty: 80,
  nabbe: 90,
  ninety: 90,
};

const FRACTION: Record<string, number> = {
  saadhe: 0.5,
  savva: 0.25,
  paune: -0.25,
};

export type AmountSpan = {
  value: number;
  start: number;
  end: number;
  next?: string;
};

function clean(n: number): number {
  const r = Math.round(n);
  if (Math.abs(n - r) < 1e-6) return r;
  return Math.round(n * 100) / 100;
}

function isDigits(token: string): boolean {
  return /^\d+(\.\d+)?$/.test(token);
}

/**
 * Indian grouping: "char sau pachaas" = 450, "do hazaar" = 2000,
 * "saadhe char sau" = 450, "paune char sau" = 375, "dhai sau" = 250.
 */
export function findAmounts(tokens: string[]): AmountSpan[] {
  const spans: AmountSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    const canStart =
      token in FRACTION ||
      token === "dhai" ||
      token === "dedh" ||
      token === "sau" ||
      token === "hazaar" ||
      token === "lakh" ||
      token in SMALL ||
      isDigits(token);
    if (!canStart) {
      i += 1;
      continue;
    }
    const parsed = parseCompound(tokens, i);
    if (!parsed) {
      i += 1;
      continue;
    }
    spans.push({
      value: parsed.value,
      start: i,
      end: parsed.end,
      next: tokens[parsed.end],
    });
    i = parsed.end;
  }
  return spans;
}

function parseCompound(tokens: string[], start: number): { value: number; end: number } | null {
  let total = 0;
  let current = 0;
  let frac: number | null = null;
  let saw = false;
  let j = start;

  if (tokens[j] in FRACTION) {
    frac = FRACTION[tokens[j]];
    j += 1;
  }

  while (j < tokens.length) {
    const t = tokens[j];
    if (t === "dhai") {
      current = 2.5;
      frac = null;
      saw = true;
      j += 1;
      continue;
    }
    if (t === "dedh") {
      current = 1.5;
      frac = null;
      saw = true;
      j += 1;
      continue;
    }
    if (t in SMALL || isDigits(t)) {
      let n = t in SMALL ? SMALL[t] : Number(t);
      if (frac !== null) {
        n += frac;
        frac = null;
      }
      current += n;
      saw = true;
      j += 1;
      continue;
    }
    if (t === "sau") {
      let n = current === 0 ? 1 : current;
      if (frac !== null && current === 0) n += frac;
      frac = null;
      current = n * 100;
      saw = true;
      j += 1;
      continue;
    }
    if (t === "hazaar") {
      let n = current === 0 ? 1 : current;
      if (frac !== null && current === 0) n += frac;
      frac = null;
      total += n * 1000;
      current = 0;
      saw = true;
      j += 1;
      continue;
    }
    if (t === "lakh") {
      let n = current === 0 ? 1 : current;
      if (frac !== null && current === 0) n += frac;
      frac = null;
      total += n * 100000;
      current = 0;
      saw = true;
      j += 1;
      continue;
    }
    break;
  }

  if (!saw || frac !== null) return null;
  return { value: clean(total + current), end: j };
}

export function amountsIn(text: string): number[] {
  return findAmounts(tokenize(normalize(text))).map((s) => s.value);
}

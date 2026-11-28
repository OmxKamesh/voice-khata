const WEEKDAY: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

export function kolkataYMD(ts: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ts);
}

export function kolkataMidnight(ts: number): number {
  return new Date(`${kolkataYMD(ts)}T00:00:00+05:30`).getTime();
}

/** Shift by whole Kolkata days, then set the clock. dayOffset 0 is today. */
export function kolkataShift(now: number, dayOffset: number, hour: number, minute = 0): number {
  return kolkataMidnight(now) + dayOffset * 86_400_000 + hour * 3_600_000 + minute * 60_000;
}

export function startOfWeek(now: number): number {
  const midnight = kolkataMidnight(now);
  const wd = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
  }).format(now);
  const delta = WEEKDAY[wd] ?? 0;
  return midnight - delta * 86_400_000;
}

export function formatDay(ts: number, lang: string): string {
  return new Intl.DateTimeFormat(lang, {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(ts);
}

export function formatLongDay(ts: number, lang: string): string {
  return new Intl.DateTimeFormat(lang, {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(ts);
}

// Tot l'horari del club és a l'hora de Madrid, sigui on sigui el servidor.
export const TZ = "Europe/Madrid";

/** Data YYYY-MM-DD d'un instant, a l'hora de Madrid */
export function madridDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Converteix "2026-12-17" + "07:00" (hora de Madrid) a un Date real */
export function madridToDate(day: string, time: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asMadrid = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  return new Date(guess.getTime() - (asMadrid - guess.getTime()));
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** 1 = dilluns ... 7 = diumenge */
export function weekday(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function mondayOf(day: string): string {
  return addDays(day, 1 - weekday(day));
}

export function hhmm(iso: string): string {
  return new Intl.DateTimeFormat("ca-ES", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function dayLabel(day: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }): string {
  return new Intl.DateTimeFormat("ca-ES", { timeZone: "UTC", ...opts }).format(new Date(day + "T12:00:00Z"));
}

export function euros(cents: number): string {
  return new Intl.NumberFormat("ca-ES", { style: "currency", currency: "EUR" }).format(cents / 100);
}

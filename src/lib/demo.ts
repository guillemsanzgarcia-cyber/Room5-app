// MODE DEMO: dades de prova en memòria, per veure l'app sense cap compte creat.
// S'activa sola quan no hi ha claus de Supabase al fitxer .env.local.
import type { BoardRow, ClassType, ClockIn, Invite, Member, Notice, Payment, Plan, Pr, TemplateRow, Wod } from "./types";
import { horari } from "./horari";
import { addDays, madridDate, madridToDate, mondayOf } from "./time";

export const PLANS: Plan[] = [
  { id: "casual-estudiant", name: "Casual Estudiant", price_cents: 5700, guided_per_month: 9, open_per_month: 4 },
  { id: "casual", name: "Casual", price_cents: 6900, guided_per_month: 9, open_per_month: 4 },
  { id: "regular", name: "Regular", price_cents: 7800, guided_per_month: 13, open_per_month: 4 },
  { id: "fiera", name: "Fiera", price_cents: 8800, guided_per_month: 20, open_per_month: null },
  { id: "infinity", name: "Infinity", price_cents: 9300, guided_per_month: null, open_per_month: null },
  { id: "entrenador", name: "Entrenador", price_cents: 0, guided_per_month: null, open_per_month: null, public: false },
];

export const CLASS_TYPES: ClassType[] = [
  { id: "wod", name: "WOD", kind: "dirigida", color: "#2F7BC4" },
  { id: "hybrid", name: "Hybrid", kind: "dirigida", color: "#E0B100" },
  { id: "core", name: "Core & Mobility", kind: "dirigida", color: "#8A5CC8" },
  { id: "funcional", name: "Functional Strength", kind: "dirigida", color: "#66AD38" },
  { id: "haltero", name: "Halterofília", kind: "dirigida", color: "#E2552B" },
  { id: "teamwod", name: "Team WOD", kind: "dirigida", color: "#D42A33" },
  { id: "open", name: "Open Box", kind: "lliure", color: "#8B95A5" },
  { id: "event", name: "Esdeveniment", kind: "dirigida", color: "#0D1B2E" },
];


export type DemoSession = {
  id: string; starts_at: string; ends_at: string; class_type_id: string; space: string;
  capacity: number; coach: string | null; fakeBooked: number; title: string | null; cancelled: boolean;
};
export type DemoBooking = {
  id: string; session_id: string; user_id: string; status: "reservada" | "cancel·lada" | "perduda"; used_extra: boolean; attended?: boolean | null;
};

type Store = {
  sessions: DemoSession[];
  bookings: DemoBooking[];
  wods: Wod[];
  members: (Member & { email: string })[];
  generatedWeeks: Set<string>;
  template: TemplateRow[];
  waitlist: { session_id: string; user_id: string; at: number }[];
  notices: (Notice & { user_id: string })[];
  results: (Omit<BoardRow, "bumps" | "bumped" | "name"> & { wod_id: string; bumpers: string[] })[];
  prs: (Pr & { user_id: string })[];
  phones: Record<string, string>;
  invites: Invite[];
  clocks: ClockIn[];
  payments: Payment[];
  discounts: { user_id: string; period: string; pct: number; reason: string }[];
};

export const DEMO_USER_ID = "demo-guillem";

function seed(): Store {
  const today = madridDate();
  const store: Store = {
    sessions: [], bookings: [], wods: [], generatedWeeks: new Set(),
    waitlist: [], notices: [], results: [], prs: [], phones: { m3: "600111222" }, invites: [], clocks: [], payments: [], discounts: [],
    template: horari().map((h, i) => ({ id: i + 1, weekday: h.weekday, start_time: h.start, end_time: h.end, class_type_id: h.type, space: h.space, capacity: h.capacity })),
    members: [
      { id: DEMO_USER_ID, full_name: "Guillem (prova)", email: "prova@room5.cat", plan_id: "regular", role: "staff", extra_credits: 0, active: true },
      { id: "m2", full_name: "Laia Puig", email: "laia@example.com", plan_id: "fiera", role: "soci", extra_credits: 0, active: true },
      { id: "m3", full_name: "Marc Soler", email: "marc@example.com", plan_id: "casual", role: "soci", extra_credits: 1, active: true },
      { id: "m4", full_name: "Núria Vila", email: "nuria@example.com", plan_id: "infinity", role: "soci", extra_credits: 0, active: true },
      { id: "m5", full_name: "Pau Ferrer", email: "pau@example.com", plan_id: "casual-estudiant", role: "soci", extra_credits: 0, active: true },
    ],
  };
  generateWeekInto(store, mondayOf(today));
  generateWeekInto(store, addDays(mondayOf(today), 7));
  store.wods.push(
    { id: "w1", day: today, class_type_id: "wod", title: "Fran modificat", body: "For time:\n21-15-9\nThrusters 40/30 kg\nPull-ups\n\nTime cap: 10 min" },
    { id: "w2", day: today, class_type_id: "hybrid", title: "6 rounds for time", body: "6 rounds:\n400 m run\n15 wall balls 9/6 kg\n10 burpees over the bar" },
  );
  // dades de prova perquè es vegi viu
  store.notices.push({ id: "n1", user_id: DEMO_USER_ID, body: "Benvingut/da a la nova app de Room5! 💪", link: null, read: false, created_at: new Date().toISOString() });
  store.results.push(
    { id: "r1", wod_id: "w1", user_id: "m2", score: "6:42", rx: true, note: null, bumpers: ["m4"] },
    { id: "r2", wod_id: "w1", user_id: "m4", score: "7:15", rx: true, note: "Thrusters partits", bumpers: [] },
    { id: "r3", wod_id: "w1", user_id: "m5", score: "8:30", rx: false, note: "30 kg", bumpers: ["m2", "m4"] },
  );
  store.prs.push(
    { id: "p1", user_id: DEMO_USER_ID, exercise: "Back squat", value: 100, unit: "kg", day: addDays(today, -40), note: null },
    { id: "p2", user_id: DEMO_USER_ID, exercise: "Back squat", value: 110, unit: "kg", day: addDays(today, -5), note: null },
    { id: "p3", user_id: DEMO_USER_ID, exercise: "Fran", value: 420, unit: "temps", day: addDays(today, -20), note: null },
  );
  // reserves passades del soci de prova (per a la barra de constància)
  const now = Date.now();
  store.sessions.filter((x) => new Date(x.starts_at).getTime() < now && x.class_type_id === "wod").slice(0, 6)
    .forEach((x, i) => store.bookings.push({ id: `bp${i}`, session_id: x.id, user_id: DEMO_USER_ID, status: "reservada", used_extra: false }));
  // quotes de prova d'aquest mes
  const period = today.slice(0, 8) + "01";
  store.payments.push(
    { id: "pay1", user_id: "m2", name: "Laia Puig", amount_cents: 8800, method: "domiciliacio", concept: "quota", period, qty: 1, status: "pagat", note: null, created_at: new Date(Date.now() - 86400_000 * 10).toISOString() },
    { id: "pay2", user_id: "m4", name: "Núria Vila", amount_cents: 9300, method: "efectiu", concept: "quota", period, qty: 1, status: "pagat", note: null, created_at: new Date(Date.now() - 3600_000 * 3).toISOString() },
    { id: "pay3", user_id: "m3", name: "Marc Soler", amount_cents: 1200, method: "bizum", concept: "sessio_solta", period: null, qty: 1, status: "pagat", note: null, created_at: new Date(Date.now() - 3600_000).toISOString() },
  );
  // socis apuntats a les classes d'avui (per passar llista)
  store.sessions.filter((x) => madridDate(new Date(x.starts_at)) === today && x.class_type_id !== "open")
    .forEach((x, i) => ["m2", "m3", "m4", "m5"].slice(0, 2 + (i % 3)).forEach((u, j) =>
      store.bookings.push({ id: `bt${i}-${j}`, session_id: x.id, user_id: u, status: "reservada", used_extra: false, attended: null })));
  return store;
}

let counter = 1000;
function generateWeekInto(store: Store, monday: string): number {
  if (store.generatedWeeks.has(monday)) return 0;
  store.generatedWeeks.add(monday);
  let n = 0;
  for (const { weekday: wd, start_time: s, end_time: e, class_type_id: ct, space: sp, capacity } of store.template) {
    const day = addDays(monday, wd - 1);
    {
      const start = madridToDate(day, s);
      // ocupació inventada perquè es vegi realista
      const fake = (start.getUTCHours() * 7 + wd * 3) % 13;
      store.sessions.push({
        id: `s${counter++}`, starts_at: start.toISOString(), ends_at: madridToDate(day, e).toISOString(),
        class_type_id: ct, space: sp, capacity, coach: null, fakeBooked: Math.min(fake, capacity), title: null, cancelled: false,
      });
      n++;
    }
  }
  return n;
}

const g = globalThis as unknown as { __room5demo?: Store };
export function demo(): Store {
  if (!g.__room5demo) g.__room5demo = seed();
  return g.__room5demo;
}
export function demoId() {
  return `s${counter++}`;
}

export function demoGenerateWeek(monday: string): number {
  return generateWeekInto(demo(), monday);
}

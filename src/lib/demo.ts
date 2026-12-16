// MODE DEMO: dades de prova en memòria, per veure l'app sense cap compte creat.
// S'activa sola quan no hi ha claus de Supabase al fitxer .env.local.
import type { ClassType, Member, Plan, TemplateRow, Wod } from "./types";
import { horari } from "./horari";
import { addDays, madridDate, madridToDate, mondayOf } from "./time";

export const PLANS: Plan[] = [
  { id: "casual-estudiant", name: "Casual Estudiant", price_cents: 5700, guided_per_month: 9, open_per_month: 4 },
  { id: "casual", name: "Casual", price_cents: 6900, guided_per_month: 9, open_per_month: 4 },
  { id: "regular", name: "Regular", price_cents: 7800, guided_per_month: 13, open_per_month: 4 },
  { id: "fiera", name: "Fiera", price_cents: 8800, guided_per_month: 20, open_per_month: null },
  { id: "infinity", name: "Infinity", price_cents: 9300, guided_per_month: null, open_per_month: null },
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
  id: string; session_id: string; user_id: string; status: "reservada" | "cancel·lada" | "perduda"; used_extra: boolean;
};

type Store = {
  sessions: DemoSession[];
  bookings: DemoBooking[];
  wods: Wod[];
  members: (Member & { email: string })[];
  generatedWeeks: Set<string>;
  template: TemplateRow[];
};

export const DEMO_USER_ID = "demo-guillem";

function seed(): Store {
  const today = madridDate();
  const store: Store = {
    sessions: [], bookings: [], wods: [], generatedWeeks: new Set(),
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
        class_type_id: ct, space: sp, capacity, coach: null, fakeBooked: Math.min(fake, capacity - 1), title: null, cancelled: false,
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

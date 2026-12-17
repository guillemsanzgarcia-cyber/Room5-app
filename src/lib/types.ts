export type Kind = "dirigida" | "lliure";

export type Plan = {
  id: string;
  name: string;
  price_cents: number;
  guided_per_month: number | null; // null = il·limitat
  open_per_month: number | null;
  public?: boolean; // false = no surt a les tarifes (p. ex. Entrenador)
};

export type ClassType = { id: string; name: string; kind: Kind; color: string };

export type Session = {
  id: string;
  starts_at: string; // ISO
  ends_at: string;
  class_type_id: string;
  class_name: string;
  kind: Kind;
  color: string;
  space: string;
  capacity: number;
  booked: number;
  coach: string | null;
  title: string | null;
  cancelled: boolean;
  myBookingId: string | null;
  waiting: number;
  myWait: number; // 0 = no estic a la cua; si no, la meva posició
};

export type Me = {
  id: string;
  full_name: string;
  email: string;
  role: "soci" | "staff";
  plan: Plan | null;
  extra_credits: number;
  usedGuided: number;
  usedOpen: number;
};

export type Wod = { id: string; day: string; class_type_id: string; title: string; body: string };

export type Member = {
  id: string;
  full_name: string;
  plan_id: string | null;
  role: "soci" | "staff";
  extra_credits: number;
  active: boolean;
  email?: string | null;
  phone?: string | null;
};

export type TemplateRow = {
  id: number;
  weekday: number;
  start_time: string; // "07:00"
  end_time: string;
  class_type_id: string;
  space: string;
  capacity: number;
};

export type SessionInput = {
  day: string; start: string; end: string; class_type_id: string;
  title: string | null; space: string; capacity: number;
};

export type Notice = { id: string; body: string; link: string | null; read: boolean; created_at: string };
export type BoardRow = { id: string; user_id: string; name: string; score: string; rx: boolean; note: string | null; bumps: number; bumped: boolean };
export type Pr = { id: string; exercise: string; value: number; unit: "kg" | "reps" | "temps"; day: string; note: string | null };
export type Activity = { id: string; full_name: string; phone: string | null; plan_id: string | null; last_visit: string | null; last30: number; prev30: number };
export type Stats = { monthVisits: number; monthTarget: number | null; weekStreak: number; lastVisit: string | null };

export type RosterRow = {
  booking_id: string;
  user_id: string;
  full_name: string;
  plan_name: string | null;
  attended: boolean | null;
  used_extra: boolean;
};

export type Invite = { email: string; full_name: string; phone: string | null; plan_id: string | null };

export type ClockIn = { id: string; user_id: string; name: string; in_at: string; out_at: string | null };

export type PayMethod = "efectiu" | "bizum" | "targeta" | "domiciliacio" | "transferencia";
export type PayConcept = "quota" | "sessio_solta" | "personal" | "botiga" | "altres";

export type Payment = {
  id: string;
  user_id: string | null;
  name: string | null;
  amount_cents: number;
  method: PayMethod;
  concept: PayConcept;
  period: string | null; // "2026-12-01"
  qty: number;
  status: "pagat" | "pendent" | "fallat" | "anul·lat";
  note: string | null;
  created_at: string;
};

export type QuotaRow = {
  user_id: string;
  name: string;
  phone: string | null;
  plan_id: string;
  plan_name: string;
  price_cents: number;
  pct: number; // descompte del mes
  due_cents: number;
  paid: Payment | null;
};

export type AdminStats = {
  incomeByMonth: { period: string; cents: number }[];          // últims 6 mesos
  incomeByConcept: { concept: string; cents: number }[];       // mes actual
  incomeByMethod: { method: string; cents: number }[];         // mes actual
  weeks: { monday: string; booked: number; capacity: number }[]; // últimes 8 setmanes (classes dirigides)
  openWeeks: { monday: string; booked: number }[];               // Open Box
  heat: { weekday: number; hour: number; pct: number; n: number }[]; // ocupació per dia i hora (4 setmanes)
  byType: { name: string; color: string; pct: number; sessions: number }[];
  plans: { name: string; members: number; cents: number }[];
  attendance: { present: number; absent: number; unmarked: number };
  activeMembers: number;
  mrrCents: number;
};

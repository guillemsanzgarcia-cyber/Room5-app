export type Kind = "dirigida" | "lliure";

export type Plan = {
  id: string;
  name: string;
  price_cents: number;
  guided_per_month: number | null; // null = il·limitat
  open_per_month: number | null;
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

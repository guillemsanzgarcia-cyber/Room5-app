// Totes les lectures i escriptures de dades passen per aquí.
// En MODE DEMO fa servir dades en memòria; si no, Supabase.
import { CLASS_TYPES, DEMO_USER_ID, PLANS, demo, demoGenerateWeek, demoId } from "./demo";
import { DEMO_MODE, supabaseServer } from "./supabase";
import { addDays, madridDate, madridToDate } from "./time";
import type { ClassType, Me, Member, Plan, Session, SessionInput, TemplateRow, Wod } from "./types";

// ---------------------------------------------------------------- lectura

export async function getPlans(): Promise<Plan[]> {
  if (DEMO_MODE) return PLANS;
  const sb = await supabaseServer();
  const { data } = await sb.from("plans").select("*").order("sort");
  return data ?? [];
}

export async function getClassTypes(): Promise<ClassType[]> {
  if (DEMO_MODE) return CLASS_TYPES;
  const sb = await supabaseServer();
  const { data } = await sb.from("class_types").select("*").order("name");
  return data ?? [];
}

function monthRange(now = new Date()) {
  const today = madridDate(now);
  const first = today.slice(0, 8) + "01";
  const [y, m] = first.split("-").map(Number);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { from: madridToDate(first, "00:00"), to: madridToDate(next, "00:00") };
}

export async function getMe(): Promise<Me | null> {
  if (DEMO_MODE) {
    const s = demo();
    const m = s.members.find((x) => x.id === DEMO_USER_ID)!;
    const { from, to } = monthRange();
    let usedGuided = 0, usedOpen = 0;
    for (const b of s.bookings) {
      if (b.user_id !== m.id || b.status === "cancel·lada" || b.used_extra) continue;
      const ses = s.sessions.find((x) => x.id === b.session_id)!;
      const t = new Date(ses.starts_at);
      if (t < from || t >= to) continue;
      const kind = CLASS_TYPES.find((c) => c.id === ses.class_type_id)!.kind;
      if (kind === "dirigida") usedGuided++; else usedOpen++;
    }
    return {
      id: m.id, full_name: m.full_name, email: m.email, role: m.role,
      plan: PLANS.find((p) => p.id === m.plan_id) ?? null, extra_credits: m.extra_credits, usedGuided, usedOpen,
    };
  }
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data: p } = await sb.from("profiles").select("*, plan:plans(*)").eq("id", auth.user.id).single();
  if (!p) return null;
  const { from, to } = monthRange();
  const { data: bs } = await sb
    .from("bookings")
    .select("status, used_extra, session:sessions!inner(starts_at, class_type:class_types(kind))")
    .eq("user_id", auth.user.id)
    .neq("status", "cancel·lada")
    .eq("used_extra", false)
    .gte("session.starts_at", from.toISOString())
    .lt("session.starts_at", to.toISOString());
  let usedGuided = 0, usedOpen = 0;
  for (const b of (bs ?? []) as unknown as { session: { class_type: { kind: string } } }[]) {
    if (b.session.class_type.kind === "dirigida") usedGuided++; else usedOpen++;
  }
  return {
    id: p.id, full_name: p.full_name, email: auth.user.email ?? "", role: p.role,
    plan: p.plan ?? null, extra_credits: p.extra_credits, usedGuided, usedOpen,
  };
}

/** Sessions d'un dia (YYYY-MM-DD, hora de Madrid) amb places ocupades i si les tinc reservades */
export async function getSessions(day: string, days = 1, includeCancelled = false): Promise<Session[]> {
  const from = madridToDate(day, "00:00");
  const to = madridToDate(addDays(day, days), "00:00");
  if (DEMO_MODE) {
    const s = demo();
    return s.sessions
      .filter((x) => new Date(x.starts_at) >= from && new Date(x.starts_at) < to && (includeCancelled || !x.cancelled))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.space.localeCompare(b.space))
      .map((x) => {
        const ct = CLASS_TYPES.find((c) => c.id === x.class_type_id)!;
        const real = s.bookings.filter((b) => b.session_id === x.id && b.status === "reservada");
        const mine = real.find((b) => b.user_id === DEMO_USER_ID);
        return {
          id: x.id, starts_at: x.starts_at, ends_at: x.ends_at, class_type_id: ct.id, class_name: x.title || ct.name, title: x.title, cancelled: x.cancelled,
          kind: ct.kind, color: ct.color, space: x.space, capacity: x.capacity, coach: x.coach,
          booked: Math.min(x.capacity, x.fakeBooked + real.length), myBookingId: mine?.id ?? null,
        };
      });
  }
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const [{ data: ses }, { data: counts }, { data: mine }] = await Promise.all([
    (includeCancelled
      ? sb.from("sessions").select("*, class_type:class_types(*)")
      : sb.from("sessions").select("*, class_type:class_types(*)").eq("cancelled", false))
      .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at").order("space"),
    sb.rpc("session_counts", { p_from: from.toISOString(), p_to: to.toISOString() }),
    sb.from("bookings").select("id, session_id").eq("user_id", auth.user?.id ?? "").eq("status", "reservada"),
  ]);
  const countMap = new Map<string, number>(((counts ?? []) as { session_id: string; booked: number }[]).map((c) => [c.session_id, c.booked]));
  const mineMap = new Map((mine ?? []).map((b) => [b.session_id, b.id]));
  return (ses ?? []).map((x) => ({
    id: x.id, starts_at: x.starts_at, ends_at: x.ends_at, class_type_id: x.class_type_id,
    class_name: x.title || x.class_type.name, title: x.title, cancelled: x.cancelled, kind: x.class_type.kind, color: x.class_type.color, space: x.space,
    capacity: x.capacity, coach: x.coach, booked: countMap.get(x.id) ?? 0, myBookingId: mineMap.get(x.id) ?? null,
  }));
}

export async function getMyUpcoming(): Promise<Session[]> {
  const today = madridDate();
  const all = await getSessions(today, 14);
  const now = Date.now();
  return all.filter((s) => s.myBookingId && new Date(s.starts_at).getTime() > now);
}

export async function getWods(day: string): Promise<Wod[]> {
  if (DEMO_MODE) return demo().wods.filter((w) => w.day === day);
  const sb = await supabaseServer();
  const { data } = await sb.from("wods").select("*").eq("day", day);
  return data ?? [];
}

export async function getMembers(): Promise<Member[]> {
  if (DEMO_MODE) return demo().members;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id, full_name, plan_id, role, extra_credits, active").order("full_name");
  return data ?? [];
}

/** Llista de socis apuntats a una sessió (només staff) */
export async function getAttendees(sessionId: string): Promise<string[]> {
  if (DEMO_MODE) {
    const s = demo();
    return s.bookings
      .filter((b) => b.session_id === sessionId && b.status === "reservada")
      .map((b) => s.members.find((m) => m.id === b.user_id)?.full_name ?? "?");
  }
  const sb = await supabaseServer();
  const { data } = await sb.from("bookings").select("profile:profiles(full_name)").eq("session_id", sessionId).eq("status", "reservada");
  return ((data ?? []) as unknown as { profile: { full_name: string } }[]).map((b) => b.profile.full_name);
}

// ---------------------------------------------------------------- escriptura
// Retornen un missatge d'error en català, o null si tot ha anat bé.

export async function bookSession(sessionId: string): Promise<string | null> {
  if (DEMO_MODE) {
    const s = demo();
    const ses = s.sessions.find((x) => x.id === sessionId);
    if (!ses) return "Aquesta classe no existeix";
    if (new Date(ses.starts_at) <= new Date()) return "Aquesta classe ja ha començat";
    const real = s.bookings.filter((b) => b.session_id === sessionId && b.status === "reservada");
    if (ses.fakeBooked + real.length >= ses.capacity) return `Classe plena (${ses.capacity} places)`;
    if (real.some((b) => b.user_id === DEMO_USER_ID)) return "Ja tens aquesta classe reservada";
    const me = (await getMe())!;
    const kind = CLASS_TYPES.find((c) => c.id === ses.class_type_id)!.kind;
    const limit = kind === "dirigida" ? me.plan?.guided_per_month : me.plan?.open_per_month;
    const used = kind === "dirigida" ? me.usedGuided : me.usedOpen;
    let used_extra = false;
    if (!me.plan || (limit != null && used >= limit)) {
      const m = s.members.find((x) => x.id === DEMO_USER_ID)!;
      if (m.extra_credits <= 0) return "No et queden sessions aquest mes. Pots comprar una sessió solta (12 €).";
      m.extra_credits--;
      used_extra = true;
    }
    s.bookings.push({ id: `b${Date.now()}`, session_id: sessionId, user_id: DEMO_USER_ID, status: "reservada", used_extra });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("book_session", { p_session: sessionId });
  return error ? error.message : null;
}

/** Retorna "cancel·lada" (gratis) o "perduda" (menys d'1 h), o un error */
export async function cancelBooking(bookingId: string): Promise<{ status?: string; error?: string }> {
  if (DEMO_MODE) {
    const s = demo();
    const b = s.bookings.find((x) => x.id === bookingId && x.status === "reservada");
    if (!b) return { error: "Reserva no trobada" };
    const ses = s.sessions.find((x) => x.id === b.session_id)!;
    const diff = new Date(ses.starts_at).getTime() - Date.now();
    if (diff <= 0) return { error: "La classe ja ha començat" };
    b.status = diff >= 3600_000 ? "cancel·lada" : "perduda";
    if (b.status === "cancel·lada" && b.used_extra) s.members.find((m) => m.id === b.user_id)!.extra_credits++;
    return { status: b.status };
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("cancel_booking", { p_booking: bookingId });
  return error ? { error: error.message } : { status: data as string };
}

export async function saveWod(w: Omit<Wod, "id">): Promise<string | null> {
  if (DEMO_MODE) {
    const s = demo();
    const i = s.wods.findIndex((x) => x.day === w.day && x.class_type_id === w.class_type_id);
    if (i >= 0) s.wods[i] = { ...s.wods[i], ...w };
    else s.wods.push({ id: `w${Date.now()}`, ...w });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("wods").upsert(w, { onConflict: "day,class_type_id" });
  return error ? error.message : null;
}

export async function generateWeek(monday: string): Promise<{ count?: number; error?: string }> {
  if (DEMO_MODE) return { count: demoGenerateWeek(monday) };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("generate_week", { p_monday: monday });
  return error ? { error: error.message } : { count: data as number };
}

export async function updateMember(id: string, fields: Partial<Pick<Member, "plan_id" | "extra_credits" | "active" | "role">>): Promise<string | null> {
  if (DEMO_MODE) {
    const m = demo().members.find((x) => x.id === id);
    if (m) Object.assign(m, fields);
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("profiles").update(fields).eq("id", id);
  return error ? error.message : null;
}

// ---------------------------------------------------------------- staff: horari

export async function getSession(id: string): Promise<Session | null> {
  if (DEMO_MODE) {
    const x = demo().sessions.find((s) => s.id === id);
    if (!x) return null;
    const day = madridDate(new Date(x.starts_at));
    return (await getSessions(day, 1, true)).find((s) => s.id === id) ?? null;
  }
  const sb = await supabaseServer();
  const { data: x } = await sb.from("sessions").select("starts_at").eq("id", id).single();
  if (!x) return null;
  return (await getSessions(madridDate(new Date(x.starts_at)), 1, true)).find((s) => s.id === id) ?? null;
}

function toRow(i: SessionInput) {
  return {
    starts_at: madridToDate(i.day, i.start).toISOString(),
    ends_at: madridToDate(i.day, i.end).toISOString(),
    class_type_id: i.class_type_id, title: i.title || null, space: i.space, capacity: i.capacity,
  };
}

function friendly(msg: string) {
  return msg.includes("sessions_slot_active") ? "Ja hi ha una classe a aquesta hora i espai." : msg;
}

export async function addSession(i: SessionInput): Promise<string | null> {
  const row = toRow(i);
  if (row.ends_at <= row.starts_at) return "L'hora de final ha de ser després de la d'inici.";
  if (DEMO_MODE) {
    const s = demo();
    if (s.sessions.some((x) => !x.cancelled && x.starts_at === row.starts_at && x.space === row.space)) return "Ja hi ha una classe a aquesta hora i espai.";
    s.sessions.push({ id: demoId(), ...row, coach: null, fakeBooked: 0, cancelled: false });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("sessions").insert(row);
  return error ? friendly(error.message) : null;
}

export async function updateSession(id: string, i: SessionInput): Promise<string | null> {
  const row = toRow(i);
  if (row.ends_at <= row.starts_at) return "L'hora de final ha de ser després de la d'inici.";
  if (DEMO_MODE) {
    const s = demo();
    if (s.sessions.some((x) => x.id !== id && !x.cancelled && x.starts_at === row.starts_at && x.space === row.space)) return "Ja hi ha una classe a aquesta hora i espai.";
    const x = s.sessions.find((x) => x.id === id);
    if (x) Object.assign(x, row);
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("sessions").update(row).eq("id", id);
  return error ? friendly(error.message) : null;
}

/** Anul·la una classe: les reserves es tornen sense cost. Retorna quantes reserves s'han tornat. */
export async function cancelSession(id: string): Promise<{ count?: number; error?: string }> {
  if (DEMO_MODE) {
    const s = demo();
    const x = s.sessions.find((x) => x.id === id);
    if (!x) return { error: "No trobada" };
    x.cancelled = true;
    let n = 0;
    for (const b of s.bookings) {
      if (b.session_id !== id || b.status !== "reservada") continue;
      b.status = "cancel·lada"; n++;
      if (b.used_extra) s.members.find((m) => m.id === b.user_id)!.extra_credits++;
    }
    return { count: n };
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("cancel_session", { p_session: id });
  return error ? { error: error.message } : { count: data as number };
}

export async function restoreSession(id: string): Promise<string | null> {
  if (DEMO_MODE) {
    const x = demo().sessions.find((x) => x.id === id);
    if (x) x.cancelled = false;
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("sessions").update({ cancelled: false }).eq("id", id);
  return error ? friendly(error.message) : null;
}

export async function getTemplate(): Promise<TemplateRow[]> {
  if (DEMO_MODE) return [...demo().template].sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
  const sb = await supabaseServer();
  const { data } = await sb.from("schedule_template").select("*").order("weekday").order("start_time");
  return (data ?? []).map((r) => ({ ...r, start_time: r.start_time.slice(0, 5), end_time: r.end_time.slice(0, 5) }));
}

export async function addTemplateRow(r: Omit<TemplateRow, "id">): Promise<string | null> {
  if (r.end_time <= r.start_time) return "L'hora de final ha de ser després de la d'inici.";
  if (DEMO_MODE) {
    const t = demo().template;
    t.push({ id: Math.max(0, ...t.map((x) => x.id)) + 1, ...r });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("schedule_template").insert(r);
  return error ? error.message : null;
}

export async function deleteTemplateRow(id: number): Promise<string | null> {
  if (DEMO_MODE) {
    const t = demo().template;
    const i = t.findIndex((x) => x.id === id);
    if (i >= 0) t.splice(i, 1);
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("schedule_template").delete().eq("id", id);
  return error ? error.message : null;
}

/** Copia les classes d'una setmana a una altra (només als forats lliures). Retorna quantes. */
export async function copyWeek(fromMonday: string, toMonday: string): Promise<{ count?: number; error?: string }> {
  const [src, dst] = await Promise.all([getSessions(fromMonday, 7), getSessions(toMonday, 7, true)]);
  const taken = new Set(dst.filter((s) => !s.cancelled).map((s) => `${new Date(s.starts_at).getTime()}|${s.space}`));
  const shift = madridToDate(toMonday, "12:00").getTime() - madridToDate(fromMonday, "12:00").getTime();
  const rows = src
    .map((s) => ({
      starts_at: new Date(new Date(s.starts_at).getTime() + shift).toISOString(),
      ends_at: new Date(new Date(s.ends_at).getTime() + shift).toISOString(),
      class_type_id: s.class_type_id, title: s.title, space: s.space, capacity: s.capacity,
    }))
    .filter((r) => !taken.has(`${new Date(r.starts_at).getTime()}|${r.space}`));
  if (!rows.length) return { count: 0 };
  if (DEMO_MODE) {
    const st = demo();
    for (const r of rows) st.sessions.push({ id: demoId(), ...r, coach: null, fakeBooked: 0, cancelled: false });
    return { count: rows.length };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("sessions").insert(rows);
  return error ? { error: friendly(error.message) } : { count: rows.length };
}

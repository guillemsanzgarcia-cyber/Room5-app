// Totes les lectures i escriptures de dades passen per aquí.
// En MODE DEMO fa servir dades en memòria; si no, Supabase.
import { cache } from "react";
import { CLASS_TYPES, DEMO_USER_ID, PLANS, demo, demoGenerateWeek, demoId } from "./demo";
import { DEMO_MODE, supabaseServer } from "./supabase";
import { addDays, madridDate, madridToDate, mondayOf } from "./time";
import type { Activity, AdminStats, BoardRow, ClassType, ClockIn, Invite, Me, Member, PayConcept, PayMethod, Payment, QuotaRow, RosterRow, Notice, Plan, Pr, Session, SessionInput, Stats, TemplateRow, Wod } from "./types";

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

export const getMe = cache(async (): Promise<Me | null> => {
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
  const { from, to } = monthRange();
  // perfil i sessions del mes a la vegada
  const [{ data: p }, { data: bs }] = await Promise.all([
    sb.from("profiles").select("*, plan:plans(*)").eq("id", auth.user.id).single(),
    sb.from("bookings")
      .select("status, used_extra, session:sessions!inner(starts_at, class_type:class_types(kind))")
      .eq("user_id", auth.user.id)
      .neq("status", "cancel·lada")
      .eq("used_extra", false)
      .gte("session.starts_at", from.toISOString())
      .lt("session.starts_at", to.toISOString()),
  ]);
  if (!p) return null;
  let usedGuided = 0, usedOpen = 0;
  for (const b of (bs ?? []) as unknown as { session: { class_type: { kind: string } } }[]) {
    if (b.session.class_type.kind === "dirigida") usedGuided++; else usedOpen++;
  }
  return {
    id: p.id, full_name: p.full_name, email: auth.user.email ?? "", role: p.role,
    plan: p.plan ?? null, extra_credits: p.extra_credits, usedGuided, usedOpen,
  };
});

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
          waiting: s.waitlist.filter((w) => w.session_id === x.id).length,
          myWait: (() => { const q = s.waitlist.filter((w) => w.session_id === x.id).sort((a, b) => a.at - b.at); const i = q.findIndex((w) => w.user_id === DEMO_USER_ID); return i + 1; })(),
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
  type Count = { session_id: string; booked: number; waiting: number; my_wait: number };
  const countMap = new Map<string, Count>(((counts ?? []) as Count[]).map((c) => [c.session_id, c]));
  const mineMap = new Map((mine ?? []).map((b) => [b.session_id, b.id]));
  return (ses ?? []).map((x) => ({
    id: x.id, starts_at: x.starts_at, ends_at: x.ends_at, class_type_id: x.class_type_id,
    class_name: x.title || x.class_type.name, title: x.title, cancelled: x.cancelled, kind: x.class_type.kind, color: x.class_type.color, space: x.space,
    capacity: x.capacity, coach: x.coach, booked: countMap.get(x.id)?.booked ?? 0, myBookingId: mineMap.get(x.id) ?? null,
    waiting: countMap.get(x.id)?.waiting ?? 0, myWait: countMap.get(x.id)?.my_wait ?? 0,
  }));
}

export async function getMyUpcoming(): Promise<Session[]> {
  const now = Date.now();
  if (DEMO_MODE) {
    const all = await getSessions(madridDate(), 14);
    return all.filter((s) => s.myBookingId && new Date(s.starts_at).getTime() > now);
  }
  // Només les meves reserves (abans es carregaven totes les classes de 2 setmanes)
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const { data } = await sb.from("bookings")
    .select("id, session:sessions!inner(*, class_type:class_types(*))")
    .eq("user_id", auth.user?.id ?? "").eq("status", "reservada")
    .gt("session.starts_at", new Date(now).toISOString())
    .order("session(starts_at)").limit(10);
  type Row = { id: string; session: { id: string; starts_at: string; ends_at: string; class_type_id: string; title: string | null; cancelled: boolean; space: string; capacity: number; coach: string | null; class_type: { name: string; kind: "dirigida" | "lliure"; color: string } } };
  const rows = ((data ?? []) as unknown as Row[]).sort((a, b) => a.session.starts_at.localeCompare(b.session.starts_at));
  if (!rows.length) return [];
  const { data: counts } = await sb.rpc("session_counts", { p_from: rows[0].session.starts_at, p_to: new Date(new Date(rows[rows.length - 1].session.starts_at).getTime() + 1000).toISOString() });
  const cm = new Map(((counts ?? []) as { session_id: string; booked: number }[]).map((c) => [c.session_id, c.booked]));
  return rows.map(({ id, session: x }) => ({
    id: x.id, starts_at: x.starts_at, ends_at: x.ends_at, class_type_id: x.class_type_id,
    class_name: x.title || x.class_type.name, title: x.title, cancelled: x.cancelled, kind: x.class_type.kind, color: x.class_type.color,
    space: x.space, capacity: x.capacity, coach: x.coach, booked: cm.get(x.id) ?? 0, myBookingId: id, waiting: 0, myWait: 0,
  }));
}

/** La propera classe dirigida amb places (per suggerir-la a l'Inici) */
export async function getNextOpenClass(): Promise<Session | null> {
  const now = Date.now();
  for (let i = 0; i < 3; i++) {
    const list = await getSessions(addDays(madridDate(), i));
    const s = list.find((x) => x.kind === "dirigida" && !x.myBookingId && x.booked < x.capacity && new Date(x.starts_at).getTime() - now > 30 * 60_000);
    if (s) return s;
  }
  return null;
}

export async function getWods(day: string): Promise<Wod[]> {
  if (DEMO_MODE) return demo().wods.filter((w) => w.day === day);
  const sb = await supabaseServer();
  const { data } = await sb.from("wods").select("*").eq("day", day);
  return data ?? [];
}

export async function getMembers(): Promise<Member[]> {
  if (DEMO_MODE) { const d = demo(); return d.members.map((m) => ({ ...m, phone: d.phones[m.id] ?? null })); }
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id, full_name, plan_id, role, extra_credits, active, email, phone").order("full_name");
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

// ---------------------------------------------------------------- llista d'espera

export async function joinWaitlist(sessionId: string): Promise<{ pos?: number; error?: string }> {
  if (DEMO_MODE) {
    const s = demo();
    const ses = s.sessions.find((x) => x.id === sessionId);
    if (!ses || new Date(ses.starts_at).getTime() - Date.now() < 3600_000) return { error: "La llista d'espera es tanca 1 hora abans de la classe" };
    if (!s.waitlist.some((w) => w.session_id === sessionId && w.user_id === DEMO_USER_ID))
      s.waitlist.push({ session_id: sessionId, user_id: DEMO_USER_ID, at: Date.now() });
    return { pos: s.waitlist.filter((w) => w.session_id === sessionId).length };
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("join_waitlist", { p_session: sessionId });
  return error ? { error: error.message } : { pos: data as number };
}

export async function leaveWaitlist(sessionId: string): Promise<string | null> {
  if (DEMO_MODE) {
    const s = demo();
    s.waitlist = s.waitlist.filter((w) => !(w.session_id === sessionId && w.user_id === DEMO_USER_ID));
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("leave_waitlist", { p_session: sessionId });
  return error ? error.message : null;
}

/** Noms de pila de qui ve a la classe */
export async function getPeople(sessionId: string): Promise<string[]> {
  if (DEMO_MODE) {
    const ses = demo().sessions.find((x) => x.id === sessionId);
    const fake = ["Laia", "Marc", "Núria", "Pau", "Jordi", "Anna", "Oriol", "Marta", "Pol", "Clara", "Arnau", "Júlia", "Gerard", "Berta", "Roger", "Ona", "Xavi", "Sara", "Albert", "Mireia"];
    const real = (await getAttendees(sessionId)).map((n) => n.split(" ")[0]);
    return [...real, ...fake.slice(0, ses?.fakeBooked ?? 0)];
  }
  const sb = await supabaseServer();
  const { data } = await sb.rpc("session_people", { p_session: sessionId });
  return ((data ?? []) as { name: string }[]).map((r) => r.name);
}

// ---------------------------------------------------------------- avisos

export async function getNotices(): Promise<Notice[]> {
  if (DEMO_MODE) return demo().notices.filter((n) => n.user_id === DEMO_USER_ID).slice(-10).reverse();
  const sb = await supabaseServer();
  const { data } = await sb.from("notifications").select("id, body, link, read, created_at").order("created_at", { ascending: false }).limit(10);
  return data ?? [];
}

export async function markNoticesRead(): Promise<void> {
  if (DEMO_MODE) { demo().notices.forEach((n) => (n.read = true)); return; }
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  await sb.from("notifications").update({ read: true }).eq("user_id", auth.user?.id ?? "").eq("read", false);
}

// ---------------------------------------------------------------- resultats del WOD

export async function getBoard(wodId: string): Promise<BoardRow[]> {
  if (DEMO_MODE) {
    const s = demo();
    return s.results.filter((r) => r.wod_id === wodId).map((r) => ({
      id: r.id, user_id: r.user_id, score: r.score, rx: r.rx, note: r.note,
      name: s.members.find((m) => m.id === r.user_id)?.full_name ?? "?",
      bumps: r.bumpers.length, bumped: r.bumpers.includes(DEMO_USER_ID),
    })).sort((a, b) => Number(b.rx) - Number(a.rx));
  }
  const sb = await supabaseServer();
  const { data } = await sb.rpc("wod_board", { p_wod: wodId });
  return (data ?? []) as BoardRow[];
}

export async function saveResult(wodId: string, score: string, rx: boolean, note: string | null): Promise<string | null> {
  if (!score.trim()) return "Escriu el resultat";
  if (DEMO_MODE) {
    const s = demo();
    const r = s.results.find((x) => x.wod_id === wodId && x.user_id === DEMO_USER_ID);
    if (r) Object.assign(r, { score, rx, note });
    else s.results.push({ id: `r${Date.now()}`, wod_id: wodId, user_id: DEMO_USER_ID, score, rx, note, bumpers: [] });
    return null;
  }
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const { error } = await sb.from("results").upsert({ wod_id: wodId, user_id: auth.user?.id, score, rx, note }, { onConflict: "wod_id,user_id" });
  return error ? error.message : null;
}

export async function toggleBump(resultId: string): Promise<void> {
  if (DEMO_MODE) {
    const r = demo().results.find((x) => x.id === resultId);
    if (r) r.bumpers = r.bumpers.includes(DEMO_USER_ID) ? r.bumpers.filter((x) => x !== DEMO_USER_ID) : [...r.bumpers, DEMO_USER_ID];
    return;
  }
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id ?? "";
  const { data } = await sb.from("result_bumps").select("result_id").eq("result_id", resultId).eq("user_id", uid);
  if (data?.length) await sb.from("result_bumps").delete().eq("result_id", resultId).eq("user_id", uid);
  else await sb.from("result_bumps").insert({ result_id: resultId, user_id: uid });
}

// ---------------------------------------------------------------- marques personals

export async function getPrs(): Promise<Pr[]> {
  if (DEMO_MODE) return demo().prs.filter((p) => p.user_id === DEMO_USER_ID).sort((a, b) => b.day.localeCompare(a.day));
  const sb = await supabaseServer();
  const { data } = await sb.from("prs").select("id, exercise, value, unit, day, note").order("day", { ascending: false });
  return (data ?? []).map((p) => ({ ...p, value: Number(p.value) }));
}

export async function addPr(p: Omit<Pr, "id">): Promise<string | null> {
  if (!p.exercise.trim() || !(p.value > 0)) return "Falten dades";
  if (DEMO_MODE) { demo().prs.push({ id: `p${Date.now()}`, user_id: DEMO_USER_ID, ...p }); return null; }
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const { error } = await sb.from("prs").insert({ ...p, user_id: auth.user?.id });
  return error ? error.message : null;
}

export async function deletePr(id: string): Promise<void> {
  if (DEMO_MODE) { const s = demo(); s.prs = s.prs.filter((p) => p.id !== id); return; }
  const sb = await supabaseServer();
  await sb.from("prs").delete().eq("id", id);
}

// ---------------------------------------------------------------- constància i activitat

/** Entrenaments del soci: aquest mes, objectiu de la tarifa i setmanes seguides venint */
export async function getStats(me: Me): Promise<Stats> {
  const now = Date.now();
  let visits: number[] = [];
  if (DEMO_MODE) {
    const s = demo();
    visits = s.bookings.filter((b) => b.user_id === me.id && b.status === "reservada")
      .map((b) => new Date(s.sessions.find((x) => x.id === b.session_id)!.starts_at).getTime()).filter((t) => t <= now);
  } else {
    const sb = await supabaseServer();
    const since = new Date(now - 120 * 86400_000).toISOString();
    const { data } = await sb.from("bookings").select("session:sessions!inner(starts_at)")
      .eq("user_id", me.id).eq("status", "reservada").gte("session.starts_at", since).lte("session.starts_at", new Date(now).toISOString());
    visits = ((data ?? []) as unknown as { session: { starts_at: string } }[]).map((b) => new Date(b.session.starts_at).getTime());
  }
  const month = madridDate().slice(0, 7);
  const monthVisits = visits.filter((t) => madridDate(new Date(t)).slice(0, 7) === month).length;
  // setmanes seguides amb almenys 1 entreno (la setmana actual compta si ja n'hi ha, si no, no trenca la ratxa)
  const weekOf = (t: number) => mondayOfMs(t);
  const weeks = new Set(visits.map(weekOf));
  let streak = 0;
  let w = weekOf(now);
  if (!weeks.has(w)) w -= 7 * 86400_000;
  while (weeks.has(w)) { streak++; w -= 7 * 86400_000; }
  // Objectiu = les sessions que inclou la seva tarifa (il·limitades: 16 al mes, unes 4 per setmana)
  const target = me.plan ? (me.plan.guided_per_month == null ? 16 : me.plan.guided_per_month + (me.plan.open_per_month ?? 0)) : null;
  return { monthVisits, monthTarget: target, weekStreak: streak, lastVisit: visits.length ? new Date(Math.max(...visits)).toISOString() : null };
}

function mondayOfMs(t: number): number {
  const day = madridDate(new Date(t));
  const [y, m, d] = day.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
  return Date.UTC(y, m - 1, d - wd + 1);
}

export async function getActivity(): Promise<Activity[]> {
  if (DEMO_MODE) {
    const s = demo();
    const ago = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();
    const fake: Record<string, [number | null, number, number]> = { m2: [1, 14, 12], m3: [16, 2, 9], m4: [3, 18, 20], m5: [24, 1, 6] };
    return s.members.filter((m) => m.role === "soci").map((m) => {
      const [d, l, p] = fake[m.id] ?? [null, 0, 0];
      return { id: m.id, full_name: m.full_name, phone: s.phones[m.id] ?? null, plan_id: m.plan_id, last_visit: d == null ? null : ago(d), last30: l, prev30: p };
    });
  }
  const sb = await supabaseServer();
  const { data } = await sb.rpc("member_activity");
  return (data ?? []) as Activity[];
}

export async function getMyPhone(): Promise<string> {
  if (DEMO_MODE) return demo().phones[DEMO_USER_ID] ?? "";
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const { data } = await sb.from("profiles").select("phone").eq("id", auth.user?.id ?? "").single();
  return data?.phone ?? "";
}

export async function updateMyProfile(full_name: string, phone: string): Promise<string | null> {
  if (!full_name.trim()) return "Escriu el teu nom";
  if (DEMO_MODE) {
    const s = demo();
    s.members.find((m) => m.id === DEMO_USER_ID)!.full_name = full_name;
    s.phones[DEMO_USER_ID] = phone;
    return null;
  }
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const { error } = await sb.from("profiles").update({ full_name, phone: phone || null }).eq("id", auth.user?.id ?? "");
  return error ? error.message : null;
}

// ---------------------------------------------------------------- entrenador

/** Llista d'una classe per passar llista */
export async function getRoster(sessionId: string): Promise<RosterRow[]> {
  if (DEMO_MODE) {
    const d = demo();
    return d.bookings
      .filter((b) => b.session_id === sessionId && b.status !== "cancel·lada")
      .map((b) => {
        const m = d.members.find((x) => x.id === b.user_id);
        return {
          booking_id: b.id, user_id: b.user_id, full_name: m?.full_name ?? "?",
          plan_name: PLANS.find((p) => p.id === m?.plan_id)?.name ?? null,
          attended: b.attended ?? null, used_extra: b.used_extra,
        };
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }
  const sb = await supabaseServer();
  const { data } = await sb.rpc("class_roster", { p_session: sessionId });
  return (data ?? []) as RosterRow[];
}

export async function staffAdd(userId: string, sessionId: string): Promise<string | null> {
  if (DEMO_MODE) {
    const d = demo();
    const ses = d.sessions.find((x) => x.id === sessionId);
    if (!ses || ses.cancelled) return "Aquesta classe no existeix o s'ha anul·lat";
    if (d.bookings.some((b) => b.session_id === sessionId && b.user_id === userId && b.status !== "cancel·lada")) return "Ja està apuntat";
    const m = d.members.find((x) => x.id === userId);
    if (!m) return "Soci no trobat";
    d.bookings.push({ id: `b${Date.now()}`, session_id: sessionId, user_id: userId, status: "reservada", used_extra: false,
      attended: new Date(ses.starts_at) <= new Date() ? true : null });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("staff_add", { p_user: userId, p_session: sessionId });
  return error ? error.message : null;
}

export async function staffRemove(bookingId: string): Promise<string | null> {
  if (DEMO_MODE) {
    const d = demo();
    const b = d.bookings.find((x) => x.id === bookingId);
    if (!b) return "Reserva no trobada";
    b.status = "cancel·lada";
    if (b.used_extra) { const m = d.members.find((x) => x.id === b.user_id); if (m) m.extra_credits++; }
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("staff_remove", { p_booking: bookingId });
  return error ? error.message : null;
}

export async function staffMark(bookingId: string, attended: boolean | null): Promise<string | null> {
  if (DEMO_MODE) {
    const b = demo().bookings.find((x) => x.id === bookingId);
    if (b) b.attended = attended;
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("staff_mark", { p_booking: bookingId, p_attended: attended });
  return error ? error.message : null;
}

export async function getInvites(): Promise<Invite[]> {
  if (DEMO_MODE) return demo().invites;
  const sb = await supabaseServer();
  const { data } = await sb.from("invites").select("email, full_name, phone, plan_id").order("created_at", { ascending: false });
  return data ?? [];
}

export async function addInvite(i: Invite): Promise<string | null> {
  const email = i.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "Correu no vàlid";
  if (!i.full_name.trim()) return "Falta el nom";
  if (DEMO_MODE) {
    const d = demo();
    if (d.members.some((m) => m.email.toLowerCase() === email)) return "Aquest correu ja és d'un soci";
    d.invites = [{ ...i, email }, ...d.invites.filter((x) => x.email !== email)];
    return null;
  }
  const sb = await supabaseServer();
  const { data: exists } = await sb.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (exists) return "Aquest correu ja és d'un soci";
  const { error } = await sb.from("invites").upsert({ ...i, email, full_name: i.full_name.trim() });
  return error ? error.message : null;
}

export async function deleteInvite(email: string): Promise<void> {
  if (DEMO_MODE) { const d = demo(); d.invites = d.invites.filter((x) => x.email !== email); return; }
  const sb = await supabaseServer();
  await sb.from("invites").delete().eq("email", email);
}

/** Fitxatges dels darrers 7 dies (el meu obert primer) */
export async function getClocks(): Promise<{ mine: ClockIn | null; list: ClockIn[] }> {
  const me = await getMe();
  if (!me) return { mine: null, list: [] };
  let list: ClockIn[];
  if (DEMO_MODE) {
    list = [...demo().clocks].sort((a, b) => b.in_at.localeCompare(a.in_at));
  } else {
    const sb = await supabaseServer();
    const since = new Date(Date.now() - 7 * 86400_000).toISOString();
    const { data } = await sb.from("clock_ins").select("id, user_id, in_at, out_at, profile:profiles(full_name)")
      .gte("in_at", since).order("in_at", { ascending: false });
    list = ((data ?? []) as unknown as (Omit<ClockIn, "name"> & { profile: { full_name: string } | null })[])
      .map((c) => ({ id: c.id, user_id: c.user_id, in_at: c.in_at, out_at: c.out_at, name: c.profile?.full_name ?? "?" }));
  }
  return { mine: list.find((c) => c.user_id === me.id && !c.out_at) ?? null, list };
}

export async function clockToggle(): Promise<string | null> {
  const me = await getMe();
  if (!me || me.role !== "staff") return "Només staff";
  const { mine } = await getClocks();
  const now = new Date().toISOString();
  if (DEMO_MODE) {
    const d = demo();
    if (mine) { const c = d.clocks.find((x) => x.id === mine.id); if (c) c.out_at = now; }
    else d.clocks.push({ id: `c${Date.now()}`, user_id: me.id, name: me.full_name, in_at: now, out_at: null });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = mine
    ? await sb.from("clock_ins").update({ out_at: now }).eq("id", mine.id)
    : await sb.from("clock_ins").insert({});
  return error ? error.message : null;
}

// ---------------------------------------------------------------- cobros i caixa

const PAY_COLS = "id, user_id, amount_cents, method, concept, period, qty, status, note, created_at, profile:profiles!payments_user_id_fkey(full_name)";
type PayRow = Omit<Payment, "name"> & { profile: { full_name: string } | null };
const toPayment = (r: PayRow): Payment => {
  const { profile, ...rest } = r;
  return { ...rest, name: profile?.full_name ?? null };
};

/** Cobraments entre dues dates (staff) */
export async function getPayments(from: Date, to: Date): Promise<Payment[]> {
  if (DEMO_MODE) {
    return demo().payments
      .filter((p) => { const t = new Date(p.created_at); return t >= from && t < to; })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const sb = await supabaseServer();
  const { data } = await sb.from("payments").select(PAY_COLS)
    .gte("created_at", from.toISOString()).lt("created_at", to.toISOString())
    .order("created_at", { ascending: false });
  return ((data ?? []) as unknown as PayRow[]).map(toPayment);
}

export async function getMyPayments(): Promise<Payment[]> {
  const me = await getMe();
  if (!me) return [];
  if (DEMO_MODE) return demo().payments.filter((p) => p.user_id === me.id && p.status !== "anul·lat").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const sb = await supabaseServer();
  const { data } = await sb.from("payments").select(PAY_COLS).eq("user_id", me.id).neq("status", "anul·lat")
    .order("created_at", { ascending: false }).limit(24);
  return ((data ?? []) as unknown as PayRow[]).map(toPayment);
}

/** Quotes d'un mes: qui ha pagat i qui no (period = "YYYY-MM-01") */
export async function getQuotas(period: string): Promise<QuotaRow[]> {
  const [members, plans] = await Promise.all([getMembers(), getPlans()]);
  let paid: Payment[], disc: { user_id: string; pct: number }[];
  if (DEMO_MODE) {
    const d = demo();
    paid = d.payments.filter((p) => p.concept === "quota" && p.period === period && p.status === "pagat");
    disc = d.discounts.filter((x) => x.period === period);
  } else {
    const sb = await supabaseServer();
    const [a, b] = await Promise.all([
      sb.from("payments").select(PAY_COLS).eq("concept", "quota").eq("period", period).eq("status", "pagat"),
      sb.from("discounts").select("user_id, pct").eq("period", period),
    ]);
    paid = ((a.data ?? []) as unknown as PayRow[]).map(toPayment);
    disc = b.data ?? [];
  }
  return members
    .filter((m) => m.active && m.plan_id)
    .map((m) => {
      const plan = plans.find((p) => p.id === m.plan_id);
      if (!plan || plan.price_cents <= 0) return null;
      const pct = disc.find((x) => x.user_id === m.id)?.pct ?? 0;
      return {
        user_id: m.id, name: m.full_name, phone: m.phone ?? null, plan_id: plan.id, plan_name: plan.name,
        price_cents: plan.price_cents, pct, due_cents: Math.round((plan.price_cents * (100 - pct)) / 100),
        paid: paid.find((p) => p.user_id === m.id) ?? null,
      };
    })
    .filter((x): x is QuotaRow => x !== null)
    .sort((a, b) => Number(!!a.paid) - Number(!!b.paid) || a.name.localeCompare(b.name));
}

export async function chargeQuota(userId: string, period: string, method: PayMethod, amount: number): Promise<string | null> {
  if (DEMO_MODE) {
    const d = demo();
    if (d.payments.some((p) => p.user_id === userId && p.concept === "quota" && p.period === period && p.status === "pagat")) return "Aquesta quota ja està pagada";
    const m = d.members.find((x) => x.id === userId);
    d.payments.push({ id: `pay${Date.now()}`, user_id: userId, name: m?.full_name ?? null, amount_cents: amount, method, concept: "quota", period, qty: 1, status: "pagat", note: null, created_at: new Date().toISOString() });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("payments").insert({ user_id: userId, amount_cents: amount, method, concept: "quota", period });
  if (error?.code === "23505") return "Aquesta quota ja està pagada";
  return error ? error.message : null;
}

export async function sellSessions(userId: string, qty: number, method: PayMethod): Promise<string | null> {
  if (DEMO_MODE) {
    const d = demo();
    const m = d.members.find((x) => x.id === userId);
    if (!m) return "Soci no trobat";
    m.extra_credits += qty;
    d.payments.push({ id: `pay${Date.now()}`, user_id: userId, name: m.full_name, amount_cents: qty * 1200, method, concept: "sessio_solta", period: null, qty, status: "pagat", note: null, created_at: new Date().toISOString() });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("sell_sessions", { p_user: userId, p_qty: qty, p_method: method });
  return error ? error.message : null;
}

export async function addSale(i: { user_id: string | null; amount_cents: number; method: PayMethod; concept: PayConcept; note: string | null }): Promise<string | null> {
  if (!(i.amount_cents > 0)) return "Import no vàlid";
  if (DEMO_MODE) {
    const d = demo();
    d.payments.push({ id: `pay${Date.now()}`, ...i, name: d.members.find((m) => m.id === i.user_id)?.full_name ?? null, period: null, qty: 1, status: "pagat", created_at: new Date().toISOString() });
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("payments").insert(i);
  return error ? error.message : null;
}

export async function voidPayment(id: string): Promise<string | null> {
  if (DEMO_MODE) {
    const d = demo();
    const p = d.payments.find((x) => x.id === id && x.status === "pagat");
    if (!p) return "Cobrament no trobat";
    p.status = "anul·lat";
    if (p.concept === "sessio_solta" && p.user_id) { const m = d.members.find((x) => x.id === p.user_id); if (m) m.extra_credits = Math.max(0, m.extra_credits - p.qty); }
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("void_payment", { p_id: id });
  return error ? error.message : null;
}

/** Promo «porta un amic»: 50 % de la quota del mes per als dos */
export async function addFriendPromo(a: string, b: string, period: string): Promise<string | null> {
  if (a === b) return "Tria dues persones diferents";
  const rows = [a, b].map((user_id) => ({ user_id, period, pct: 50, reason: "Porta un amic" }));
  if (DEMO_MODE) {
    const d = demo();
    d.discounts = d.discounts.filter((x) => !(x.period === period && (x.user_id === a || x.user_id === b))).concat(rows);
    return null;
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("discounts").upsert(rows, { onConflict: "user_id,period" });
  return error ? error.message : null;
}

// ---------------------------------------------------------------- estadístiques (staff)

/** Supabase torna com a màxim 1000 files per consulta: les anem demanant per pàgines */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < 20; i++) {
    const { data } = await page(i * 1000, i * 1000 + 999);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export async function getAdminStats(): Promise<AdminStats> {
  const today = madridDate();
  const thisMonday = mondayOf(today);
  const firstMonday = addDays(thisMonday, -49);              // 8 setmanes (inclosa l'actual)
  const heatFrom = addDays(today, -28);
  const monthStart = today.slice(0, 8) + "01";
  const months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const [y, m] = monthStart.split("-").map(Number);
    months.push(new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 10));
  }
  const nowIso = new Date().toISOString();

  // sessions passades de les últimes 8 setmanes amb places ocupades
  type S = { starts_at: string; class_type_id: string; capacity: number; booked: number };
  let sessions: S[];
  const attendance = { present: 0, absent: 0, unmarked: 0 };
  const [members, plans, payments] = await Promise.all([
    getMembers(), getPlans(), getPayments(madridToDate(months[0], "00:00"), new Date(Date.now() + 86400_000)),
  ]);
  if (DEMO_MODE) {
    const all = await getSessions(firstMonday, 56);
    sessions = all.filter((x) => x.starts_at < nowIso).map((x) => ({ starts_at: x.starts_at, class_type_id: x.class_type_id, capacity: x.capacity, booked: x.booked }));
    const d = demo();
    for (const b of d.bookings) {
      if (b.status === "cancel·lada") continue;
      if (b.attended === true) attendance.present++; else if (b.attended === false) attendance.absent++; else attendance.unmarked++;
    }
  } else {
    const sb = await supabaseServer();
    const from = madridToDate(firstMonday, "00:00").toISOString();
    const [ses, counts, att] = await Promise.all([
      fetchAll<{ id: string; starts_at: string; class_type_id: string; capacity: number }>((a, b) =>
        sb.from("sessions").select("id, starts_at, class_type_id, capacity").eq("cancelled", false).gte("starts_at", from).lt("starts_at", nowIso).order("starts_at").range(a, b)),
      fetchAll<{ session_id: string; booked: number }>((a, b) =>
        sb.rpc("session_counts", { p_from: from, p_to: nowIso }).range(a, b)),
      fetchAll<{ attended: boolean | null }>((a, b) =>
        sb.from("bookings").select("attended, session:sessions!inner(starts_at)").neq("status", "cancel·lada")
          .gte("session.starts_at", madridToDate(addDays(today, -30), "00:00").toISOString()).lt("session.starts_at", nowIso).range(a, b)),
    ]);
    const cm = new Map(counts.map((c) => [c.session_id, c.booked]));
    sessions = ses.map((x) => ({ ...x, booked: cm.get(x.id) ?? 0 }));
    for (const b of att) { if (b.attended === true) attendance.present++; else if (b.attended === false) attendance.absent++; else attendance.unmarked++; }
  }
  const types = await getClassTypes();
  const kindOf = (id: string) => types.find((t) => t.id === id)?.kind ?? "dirigida";

  // setmanes
  const weeks = Array.from({ length: 8 }, (_, i) => ({ monday: addDays(firstMonday, i * 7), booked: 0, capacity: 0 }));
  const openWeeks = weeks.map((w) => ({ monday: w.monday, booked: 0 }));
  const heatMap = new Map<string, { b: number; c: number; n: number }>();
  const typeMap = new Map<string, { b: number; c: number; n: number }>();
  for (const x of sessions) {
    const day = madridDate(new Date(x.starts_at));
    const wi = Math.floor((new Date(mondayOf(day) + "T12:00:00Z").getTime() - new Date(firstMonday + "T12:00:00Z").getTime()) / (7 * 86400_000));
    if (wi < 0 || wi > 7) continue;
    if (kindOf(x.class_type_id) === "lliure") { openWeeks[wi].booked += x.booked; continue; }
    weeks[wi].booked += x.booked; weeks[wi].capacity += x.capacity;
    const t = typeMap.get(x.class_type_id) ?? { b: 0, c: 0, n: 0 };
    t.b += x.booked; t.c += x.capacity; t.n++; typeMap.set(x.class_type_id, t);
    if (day >= heatFrom) {
      const wd = ((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;
      const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }).format(new Date(x.starts_at)));
      const k = `${wd}-${hour}`;
      const h = heatMap.get(k) ?? { b: 0, c: 0, n: 0 };
      h.b += x.booked; h.c += x.capacity; h.n++; heatMap.set(k, h);
    }
  }

  const paid = payments.filter((p) => p.status === "pagat");
  const monthOf = (iso: string) => madridDate(new Date(iso)).slice(0, 8) + "01";
  const sumBy = <K extends string>(list: typeof paid, key: (p: (typeof paid)[number]) => K) => {
    const m = new Map<K, number>();
    for (const p of list) m.set(key(p), (m.get(key(p)) ?? 0) + p.amount_cents);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const thisMonth = paid.filter((p) => monthOf(p.created_at) === monthStart);
  const active = members.filter((m) => m.active);

  return {
    incomeByMonth: months.map((period) => ({ period, cents: paid.filter((p) => monthOf(p.created_at) === period).reduce((a, p) => a + p.amount_cents, 0) })),
    incomeByConcept: sumBy(thisMonth, (p) => p.concept).map(([concept, cents]) => ({ concept, cents })),
    incomeByMethod: sumBy(thisMonth, (p) => p.method).map(([method, cents]) => ({ method, cents })),
    weeks, openWeeks,
    heat: [...heatMap.entries()].map(([k, v]) => { const [wd, h] = k.split("-").map(Number); return { weekday: wd, hour: h, pct: v.c ? Math.round((v.b / v.c) * 100) : 0, n: v.n }; }),
    byType: [...typeMap.entries()].map(([id, v]) => { const t = types.find((x) => x.id === id); return { name: t?.name ?? id, color: t?.color ?? "#999", pct: v.c ? Math.round((v.b / v.c) * 100) : 0, sessions: v.n }; }).sort((a, b) => b.pct - a.pct),
    plans: plans.map((p) => { const n = active.filter((m) => m.plan_id === p.id).length; return { name: p.name, members: n, cents: n * p.price_cents }; }).filter((p) => p.members > 0).sort((a, b) => b.members - a.members),
    attendance,
    activeMembers: active.length,
    mrrCents: active.reduce((a, m) => a + (plans.find((p) => p.id === m.plan_id)?.price_cents ?? 0), 0),
  };
}

"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import * as repo from "@/lib/repo";
import { DEMO_MODE, supabaseServer } from "@/lib/supabase";

export type ActionResult = { ok: boolean; message: string };

export async function bookAction(sessionId: string): Promise<ActionResult> {
  const err = await repo.bookSession(sessionId);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Reserva feta! 💪" };
}

export async function cancelAction(bookingId: string): Promise<ActionResult> {
  const r = await repo.cancelBooking(bookingId);
  revalidatePath("/", "layout");
  if (r.error) return { ok: false, message: r.error };
  return r.status === "perduda"
    ? { ok: true, message: "Cancel·lada. Faltava menys d'1 hora, així que la sessió es descompta." }
    : { ok: true, message: "Cancel·lada sense cost." };
}

async function requireStaff() {
  const me = await repo.getMe();
  if (me?.role !== "staff") throw new Error("Només staff");
}

export async function saveWodAction(form: FormData) {
  await requireStaff();
  const err = await repo.saveWod({
    day: String(form.get("day")),
    class_type_id: String(form.get("class_type_id")),
    title: String(form.get("title") ?? "").trim(),
    body: String(form.get("body") ?? "").trim(),
  });
  revalidatePath("/", "layout");
  redirect(`/admin/wod?day=${form.get("day")}&${err ? "error=" + encodeURIComponent(err) : "ok=1"}`);
}

export async function generateWeekAction(form: FormData) {
  await requireStaff();
  const monday = String(form.get("monday"));
  const r = await repo.generateWeek(monday);
  revalidatePath("/", "layout");
  redirect(`/admin/classes?week=${monday}&${r.error ? "error=" + encodeURIComponent(r.error) : "created=" + r.count}`);
}

export async function updateMemberAction(form: FormData) {
  await requireStaff();
  const plan = String(form.get("plan_id") ?? "");
  await repo.updateMember(String(form.get("id")), {
    plan_id: plan || null,
    extra_credits: Number(form.get("extra_credits") ?? 0),
    role: form.get("staff") === "on" ? "staff" : "soci",
  });
  revalidatePath("/admin/socis");
}

export async function signInAction(form: FormData) {
  if (DEMO_MODE) redirect("/");
  const email = String(form.get("email") ?? "").trim();
  const sb = await supabaseServer();
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  redirect(error ? `/login?error=${encodeURIComponent(error.message)}` : "/login?sent=1");
}

export async function signInPasswordAction(form: FormData) {
  if (DEMO_MODE) redirect("/");
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) redirect(`/login?error=${encodeURIComponent("Correu o contrasenya incorrectes")}`);
  redirect("/");
}

export async function signOutAction() {
  if (!DEMO_MODE) {
    const sb = await supabaseServer();
    await sb.auth.signOut();
  }
  redirect("/login");
}

// ---------------------------------------------------------------- staff: horari

function sessionInput(form: FormData) {
  return {
    day: String(form.get("day")),
    start: String(form.get("start")),
    end: String(form.get("end")),
    class_type_id: String(form.get("class_type_id")),
    title: String(form.get("title") ?? "").trim() || null,
    space: String(form.get("space")),
    capacity: Math.max(1, Number(form.get("capacity") ?? 12)),
  };
}
const week = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
  return new Date(Date.UTC(y, m - 1, d - w + 1)).toISOString().slice(0, 10);
};

export async function addSessionAction(form: FormData) {
  await requireStaff();
  const i = sessionInput(form);
  const err = await repo.addSession(i);
  revalidatePath("/", "layout");
  if (err) redirect(`/admin/classes/nova?day=${i.day}&error=${encodeURIComponent(err)}`);
  redirect(`/admin/classes?week=${week(i.day)}&msg=${encodeURIComponent("Classe afegida.")}`);
}

export async function updateSessionAction(form: FormData) {
  await requireStaff();
  const id = String(form.get("id"));
  const i = sessionInput(form);
  const err = await repo.updateSession(id, i);
  revalidatePath("/", "layout");
  if (err) redirect(`/admin/classes/${id}?error=${encodeURIComponent(err)}`);
  redirect(`/admin/classes?week=${week(i.day)}&msg=${encodeURIComponent("Canvis desats.")}`);
}

export async function cancelSessionAction(form: FormData) {
  await requireStaff();
  const id = String(form.get("id"));
  const day = String(form.get("day"));
  const r = await repo.cancelSession(id);
  revalidatePath("/", "layout");
  if (r.error) redirect(`/admin/classes/${id}?error=${encodeURIComponent(r.error)}`);
  const msg = r.count ? `Classe anul·lada. S'ha tornat la sessió a ${r.count} persones.` : "Classe anul·lada.";
  redirect(`/admin/classes?week=${week(day)}&msg=${encodeURIComponent(msg)}`);
}

export async function restoreSessionAction(form: FormData) {
  await requireStaff();
  const id = String(form.get("id"));
  const err = await repo.restoreSession(id);
  revalidatePath("/", "layout");
  redirect(`/admin/classes/${id}?${err ? "error=" + encodeURIComponent(err) : "ok=1"}`);
}

export async function addTemplateAction(form: FormData) {
  await requireStaff();
  const err = await repo.addTemplateRow({
    weekday: Number(form.get("weekday")),
    start_time: String(form.get("start")),
    end_time: String(form.get("end")),
    class_type_id: String(form.get("class_type_id")),
    space: String(form.get("space")),
    capacity: Math.max(1, Number(form.get("capacity") ?? 12)),
  });
  revalidatePath("/admin/horari-habitual");
  redirect(`/admin/horari-habitual?${err ? "error=" + encodeURIComponent(err) : "ok=1"}#dia-${form.get("weekday")}`);
}

export async function deleteTemplateAction(form: FormData) {
  await requireStaff();
  await repo.deleteTemplateRow(Number(form.get("id")));
  revalidatePath("/admin/horari-habitual");
  redirect(`/admin/horari-habitual#dia-${form.get("weekday")}`);
}

// ---------------------------------------------------------------- staff: calendari (sense canviar de pàgina)

export async function saveSessionInline(id: string | null, form: FormData): Promise<ActionResult> {
  await requireStaff();
  const i = sessionInput(form);
  const err = id ? await repo.updateSession(id, i) : await repo.addSession(i);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: id ? "Canvis desats." : "Classe afegida." };
}

export async function cancelSessionInline(id: string): Promise<ActionResult> {
  await requireStaff();
  const r = await repo.cancelSession(id);
  revalidatePath("/", "layout");
  if (r.error) return { ok: false, message: r.error };
  return { ok: true, message: r.count ? `Anul·lada. S'ha tornat la sessió a ${r.count} persones.` : "Classe anul·lada." };
}

export async function restoreSessionInline(id: string): Promise<ActionResult> {
  await requireStaff();
  const err = await repo.restoreSession(id);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Classe recuperada." };
}

export async function copyPrevWeekInline(monday: string): Promise<ActionResult> {
  await requireStaff();
  const [y, m, d] = monday.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 7)).toISOString().slice(0, 10);
  const r = await repo.copyWeek(prev, monday);
  revalidatePath("/", "layout");
  if (r.error) return { ok: false, message: r.error };
  return { ok: true, message: r.count ? `${r.count} classes copiades de la setmana anterior.` : "No hi havia res nou per copiar." };
}

export async function openWeekInline(monday: string): Promise<ActionResult> {
  await requireStaff();
  const r = await repo.generateWeek(monday);
  revalidatePath("/", "layout");
  if (r.error) return { ok: false, message: r.error };
  return { ok: true, message: `${r.count} classes creades amb l'horari habitual.` };
}

// ---------------------------------------------------------------- socis: espera, avisos, resultats, marques, perfil

export async function joinWaitlistAction(sessionId: string): Promise<ActionResult> {
  const r = await repo.joinWaitlist(sessionId);
  revalidatePath("/", "layout");
  return r.error ? { ok: false, message: r.error } : { ok: true, message: `T'has apuntat a la llista d'espera (posició ${r.pos}). Si s'allibera una plaça, entraràs sol i t'avisarem.` };
}

export async function leaveWaitlistAction(sessionId: string): Promise<ActionResult> {
  const err = await repo.leaveWaitlist(sessionId);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Has sortit de la llista d'espera." };
}

export async function peopleAction(sessionId: string): Promise<string[]> {
  return repo.getPeople(sessionId);
}

export async function markNoticesReadAction() {
  await repo.markNoticesRead();
  revalidatePath("/");
}

export async function saveResultAction(form: FormData) {
  const err = await repo.saveResult(String(form.get("wod_id")), String(form.get("score") ?? "").trim(), form.get("rx") === "on", String(form.get("note") ?? "").trim() || null);
  revalidatePath("/wod");
  redirect(`/wod?day=${form.get("day")}${err ? "&error=" + encodeURIComponent(err) : ""}#wod-${form.get("wod_id")}`);
}

export async function toggleBumpAction(resultId: string) {
  await repo.toggleBump(resultId);
  revalidatePath("/wod");
}

export async function addPrAction(form: FormData) {
  const unit = String(form.get("unit")) as "kg" | "reps" | "temps";
  let value = Number(String(form.get("value") ?? "").replace(",", "."));
  if (unit === "temps") {
    const [m, s] = String(form.get("value") ?? "").split(":").map(Number);
    value = (m || 0) * 60 + (s || 0);
  }
  const exercise = String(form.get("exercise") ?? "").trim();
  const before = (await repo.getPrs()).filter((p) => p.exercise.toLowerCase() === exercise.toLowerCase() && p.unit === unit);
  const err = await repo.addPr({ exercise, value, unit, day: String(form.get("day")), note: String(form.get("note") ?? "").trim() || null });
  revalidatePath("/marques");
  if (err) redirect(`/marques?error=${encodeURIComponent(err)}`);
  const best = before.length ? (unit === "temps" ? Math.min(...before.map((p) => p.value)) : Math.max(...before.map((p) => p.value))) : null;
  const isPr = best != null && (unit === "temps" ? value < best : value > best);
  redirect(`/marques?${isPr ? "pr=" + encodeURIComponent(exercise) : "ok=1"}`);
}

export async function deletePrAction(form: FormData) {
  await repo.deletePr(String(form.get("id")));
  revalidatePath("/marques");
  redirect("/marques");
}

export async function updateProfileAction(form: FormData) {
  const err = await repo.updateMyProfile(String(form.get("full_name") ?? "").trim(), String(form.get("phone") ?? "").replace(/\s/g, ""));
  revalidatePath("/", "layout");
  redirect(`/perfil?${err ? "error=" + encodeURIComponent(err) : "ok=1"}`);
}

/** Reserva diverses franges seguides d'Open Box d'una vegada */
export async function bookManyAction(sessionIds: string[]): Promise<ActionResult> {
  let done = 0;
  for (const id of sessionIds) {
    const err = await repo.bookSession(id);
    if (err) {
      revalidatePath("/", "layout");
      return { ok: done > 0, message: done ? `Reservades ${done} franges. La següent no s'ha pogut: ${err}` : err };
    }
    done++;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: done === 1 ? "Reserva feta! 💪" : `${done} franges reservades (${done * 30} min) 💪` };
}

// ---------------------------------------------------------------- entrenador

export async function markAction(bookingId: string, attended: boolean | null): Promise<ActionResult> {
  await requireStaff();
  const err = await repo.staffMark(bookingId, attended);
  return err ? { ok: false, message: err } : { ok: true, message: "" };
}

export async function staffAddAction(userId: string, sessionId: string): Promise<ActionResult> {
  await requireStaff();
  const err = await repo.staffAdd(userId, sessionId);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Apuntat ✔" };
}

export async function staffRemoveAction(bookingId: string): Promise<ActionResult> {
  await requireStaff();
  const err = await repo.staffRemove(bookingId);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Tret de la classe. Se li ha tornat la sessió." };
}

export async function memberQuickAction(id: string, fields: { active?: boolean; plan_id?: string | null; extra_credits?: number; role?: "soci" | "staff" }): Promise<ActionResult> {
  await requireStaff();
  const err = await repo.updateMember(id, fields);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Desat ✔" };
}

export async function inviteAction(form: FormData): Promise<ActionResult> {
  await requireStaff();
  const plan = String(form.get("plan_id") ?? "");
  const err = await repo.addInvite({
    email: String(form.get("email") ?? ""),
    full_name: String(form.get("full_name") ?? ""),
    phone: String(form.get("phone") ?? "").trim() || null,
    plan_id: plan || null,
  });
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Alta preparada. Quan entri amb aquest correu ja tindrà la tarifa." };
}

export async function deleteInviteAction(email: string): Promise<ActionResult> {
  await requireStaff();
  await repo.deleteInvite(email);
  revalidatePath("/", "layout");
  return { ok: true, message: "Alta esborrada" };
}

export async function clockAction(): Promise<ActionResult> {
  await requireStaff();
  const err = await repo.clockToggle();
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "" };
}

/** Posar o canviar la contrasenya (per entrar amb "Tinc contrasenya") */
export async function setPasswordAction(form: FormData) {
  const pw = String(form.get("password") ?? "");
  const pw2 = String(form.get("password2") ?? "");
  let err: string | null = null;
  if (pw.length < 8) err = "La contrasenya ha de tenir almenys 8 caràcters";
  else if (pw !== pw2) err = "Les dues contrasenyes no coincideixen";
  else if (!DEMO_MODE) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) err = /different from the old/i.test(error.message) ? "Ha de ser diferent de l'anterior" : error.message;
  }
  redirect(`/perfil?${err ? "pwerror=" + encodeURIComponent(err) : "pwok=1"}#contrasenya`);
}

// ---------------------------------------------------------------- caixa

type Method = "efectiu" | "bizum" | "targeta" | "domiciliacio" | "transferencia";
const METHODS: Method[] = ["efectiu", "bizum", "targeta", "domiciliacio", "transferencia"];
const okMethod = (m: string): m is Method => (METHODS as string[]).includes(m);

export async function chargeQuotaAction(userId: string, period: string, method: string, amount: number): Promise<ActionResult> {
  await requireStaff();
  if (!okMethod(method)) return { ok: false, message: "Forma de pagament no vàlida" };
  const err = await repo.chargeQuota(userId, period, method, amount);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Quota cobrada ✔" };
}

export async function sellSessionsAction(userId: string, qty: number, method: string): Promise<ActionResult> {
  await requireStaff();
  if (!okMethod(method)) return { ok: false, message: "Forma de pagament no vàlida" };
  const err = await repo.sellSessions(userId, qty, method);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: `${qty} ${qty === 1 ? "sessió solta venuda" : "sessions soltes venudes"} ✔` };
}

export async function addSaleAction(i: { user_id: string | null; euros: number; method: string; concept: "personal" | "botiga" | "altres"; note: string }): Promise<ActionResult> {
  await requireStaff();
  if (!okMethod(i.method)) return { ok: false, message: "Forma de pagament no vàlida" };
  const err = await repo.addSale({ user_id: i.user_id, amount_cents: Math.round(i.euros * 100), method: i.method, concept: i.concept, note: i.note.trim() || null });
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Cobrament apuntat ✔" };
}

export async function voidPaymentAction(id: string): Promise<ActionResult> {
  await requireStaff();
  const err = await repo.voidPayment(id);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Cobrament anul·lat" };
}

export async function friendPromoAction(a: string, b: string, period: string): Promise<ActionResult> {
  await requireStaff();
  const err = await repo.addFriendPromo(a, b, period);
  revalidatePath("/", "layout");
  return err ? { ok: false, message: err } : { ok: true, message: "Promo aplicada: 50 % aquest mes per als dos 🎉" };
}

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

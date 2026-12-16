"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteInviteAction, inviteAction } from "@/app/actions";
import type { Invite, Plan } from "@/lib/types";
import { useToast } from "./Toast";

const APP_URL = "https://room5-app.vercel.app";

function waInvite(inv: Invite) {
  const text = `Hola ${inv.full_name.split(" ")[0]}! 👋 Ja tens la nova app de Room5. Entra a ${APP_URL} amb el correu ${inv.email} i ja podràs reservar les classes 💪`;
  const n = (inv.phone ?? "").replace(/\D/g, "");
  const to = n ? (n.length === 9 ? "34" + n : n) : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

export function InviteForm({ plans, invites }: { plans: Plan[]; invites: Invite[] }) {
  const router = useRouter();
  const { show, node } = useToast();
  const form = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [last, setLast] = useState<Invite | null>(null);

  const submit = (fd: FormData) => start(async () => {
    const r = await inviteAction(fd);
    show(r);
    if (r.ok) {
      setLast({ email: String(fd.get("email")).trim().toLowerCase(), full_name: String(fd.get("full_name")), phone: String(fd.get("phone") || "") || null, plan_id: String(fd.get("plan_id") || "") || null });
      form.current?.reset();
      router.refresh();
    }
  });
  const planName = (id: string | null) => plans.find((p) => p.id === id)?.name ?? "Sense tarifa";
  const field = "h-12 rounded-xl border border-slate-300 px-3 bg-white text-base text-navy";

  return (
    <div className="flex flex-col gap-4">
      <form ref={form} action={submit} className="bg-white rounded-2xl p-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-xs text-muted">Nom i cognoms
          <input name="full_name" required autoComplete="off" className={field} placeholder="Laia Puig" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">Correu
          <input name="email" type="email" required autoComplete="off" inputMode="email" className={field} placeholder="laia@gmail.com" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">Telèfon (opcional)
          <input name="phone" type="tel" inputMode="tel" className={field} placeholder="600 000 000" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">Tarifa
          <select name="plan_id" defaultValue="regular" className={field}>
            <option value="">Sense tarifa</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <button disabled={pending} className="h-12 rounded-2xl bg-r5red text-white font-bold disabled:opacity-50">{pending ? "Desant…" : "Donar d'alta"}</button>
      </form>

      {last && (
        <div className="bg-emerald-50 rounded-2xl p-4 text-sm flex flex-col gap-2">
          <div><b>{last.full_name}</b> ja està preparat/da. Envia-li l&apos;enllaç perquè entri amb el seu correu:</div>
          <a href={waInvite(last)} target="_blank" rel="noreferrer" className="h-11 rounded-xl bg-[#25D366] text-white font-semibold grid place-items-center">Enviar per WhatsApp</a>
        </div>
      )}

      {invites.length > 0 && (
        <section className="bg-white rounded-2xl p-4">
          <h2 className="font-display font-bold text-xl uppercase">Pendents d&apos;entrar</h2>
          <p className="text-xs text-muted">Encara no han obert l&apos;app. Quan entrin amb aquest correu ja tindran la tarifa.</p>
          <ul className="mt-2 divide-y divide-slate-100">
            {invites.map((i) => (
              <li key={i.email} className="flex items-center gap-2 py-2 text-sm">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{i.full_name}</div>
                  <div className="text-xs text-muted truncate">{i.email} · {planName(i.plan_id)}</div>
                </div>
                <a href={waInvite(i)} target="_blank" rel="noreferrer" className="h-9 px-3 rounded-xl bg-[#25D366] text-white text-xs font-bold grid place-items-center">Enviar</a>
                <button onClick={() => start(async () => { show(await deleteInviteAction(i.email)); router.refresh(); })}
                  className="h-9 px-2 text-xs text-muted underline">esborrar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {node}
    </div>
  );
}

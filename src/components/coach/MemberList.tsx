"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { memberQuickAction } from "@/app/actions";
import type { Member, Plan } from "@/lib/types";
import { useToast } from "./Toast";

type Filter = "actius" | "baixa" | "sense" | "tots";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "actius", label: "Actius" },
  { id: "sense", label: "Sense tarifa" },
  { id: "baixa", label: "De baixa" },
  { id: "tots", label: "Tots" },
];

function initials(n: string) {
  return n.replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}
function wa(phone: string) {
  const n = phone.replace(/\D/g, "");
  return `https://wa.me/${n.length === 9 ? "34" + n : n}`;
}

export function MemberList({ members, plans, allowRole = false }: { members: Member[]; plans: Plan[]; allowRole?: boolean }) {
  const router = useRouter();
  const { show, node } = useToast();
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filter>("actius");
  const [openId, setOpenId] = useState<string | null>(null);
  const [local, setLocal] = useState<Record<string, Partial<Member>>>({});
  const [pending, start] = useTransition();

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return members
      .map((m) => ({ ...m, ...local[m.id] }))
      .filter((m) => (f === "tots" ? true : f === "baixa" ? !m.active : f === "sense" ? m.active && !m.plan_id : m.active))
      .filter((m) => !t || m.full_name.toLowerCase().includes(t) || (m.email ?? "").toLowerCase().includes(t) || (m.phone ?? "").includes(t));
  }, [members, local, q, f]);

  const save = (m: Member, fields: { active?: boolean; plan_id?: string | null; extra_credits?: number; role?: "soci" | "staff" }, msg?: string) => {
    setLocal((l) => ({ ...l, [m.id]: { ...l[m.id], ...fields } }));
    start(async () => {
      const r = await memberQuickAction(m.id, fields);
      if (!r.ok) { setLocal((l) => { const n = { ...l }; delete n[m.id]; return n; }); show(r); }
      else { show({ ok: true, message: msg ?? r.message }); router.refresh(); }
    });
  };
  const planName = (id: string | null) => plans.find((p) => p.id === id)?.name ?? "Sense tarifa";

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-bg/95 backdrop-blur flex flex-col gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca per nom, correu o telèfon…" type="search"
          className="h-12 rounded-2xl border border-slate-200 bg-white px-4 text-base" />
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {FILTERS.map((x) => (
            <button key={x.id} onClick={() => setF(x.id)}
              className={`shrink-0 h-9 px-4 rounded-full text-sm font-semibold ${f === x.id ? "bg-navy text-white" : "bg-white text-navy"}`}>{x.label}</button>
          ))}
          <span className="shrink-0 self-center text-xs text-muted pl-1">{list.length} socis</span>
        </div>
      </div>

      {list.length === 0 && <p className="bg-white rounded-2xl p-6 text-center text-muted">Cap soci amb aquest filtre.</p>}

      <ul className="flex flex-col gap-2 md:grid md:grid-cols-2 xl:grid-cols-3">
        {list.map((m) => {
          const open = openId === m.id;
          return (
            <li key={m.id} className={`bg-white rounded-2xl ${m.active ? "" : "opacity-70"}`}>
              <button onClick={() => setOpenId(open ? null : m.id)} className="w-full flex items-center gap-3 p-3 text-left">
                <span className={`w-11 h-11 shrink-0 rounded-full grid place-items-center text-sm font-bold ${m.active ? "bg-navy text-white" : "bg-slate-200 text-muted"}`}>{initials(m.full_name)}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold truncate">{m.full_name}
                    {m.role === "staff" && <span className="ml-2 text-[10px] uppercase font-bold text-r5red">staff</span>}
                  </span>
                  <span className="block text-xs text-muted truncate">
                    {m.active ? planName(m.plan_id) : "De baixa"}{m.extra_credits > 0 && ` · ${m.extra_credits} soltes`}
                  </span>
                </span>
                <span className={`text-muted transition-transform ${open ? "rotate-90" : ""}`}>›</span>
              </button>
              {open && (
                <div className="px-3 pb-3 flex flex-col gap-3 border-t border-slate-100 pt-3">
                  {(m.email || m.phone) && (
                    <div className="flex flex-wrap gap-2 text-sm">
                      {m.phone && <a href={`tel:${m.phone}`} className="h-10 px-3 rounded-xl bg-bg grid place-items-center font-semibold">📞 Trucar</a>}
                      {m.phone && <a href={wa(m.phone)} target="_blank" rel="noreferrer" className="h-10 px-3 rounded-xl bg-[#25D366] text-white grid place-items-center font-semibold">WhatsApp</a>}
                      {m.email && <a href={`mailto:${m.email}`} className="h-10 px-3 rounded-xl bg-bg grid place-items-center font-semibold truncate max-w-full">✉ {m.email}</a>}
                    </div>
                  )}
                  <label className="flex flex-col gap-1 text-xs text-muted">Tarifa
                    <select value={m.plan_id ?? ""} disabled={pending}
                      onChange={(e) => save(m, { plan_id: e.target.value || null }, `Tarifa canviada a ${planName(e.target.value || null)}`)}
                      className="h-12 rounded-xl border border-slate-300 px-3 bg-white text-base text-navy">
                      <option value="">Sense tarifa</option>
                      {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="flex-1 text-sm">Sessions soltes: <b>{m.extra_credits}</b></span>
                    <button disabled={pending || m.extra_credits <= 0} onClick={() => save(m, { extra_credits: m.extra_credits - 1 })}
                      className="w-11 h-11 rounded-xl bg-bg text-xl font-bold disabled:opacity-40">−</button>
                    <button disabled={pending} onClick={() => save(m, { extra_credits: m.extra_credits + 1 }, "Sessió solta afegida ✔")}
                      className="w-11 h-11 rounded-xl bg-navy text-white text-xl font-bold">+</button>
                  </div>
                  {allowRole && (
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={m.role === "staff"} disabled={pending}
                        onChange={(e) => save(m, { role: e.target.checked ? "staff" : "soci" }, e.target.checked ? "Ara és staff" : "Ja no és staff")}
                        className="accent-r5red w-5 h-5" />
                      Staff (pot passar llista i entrar a Admin)
                    </label>
                  )}
                  {m.active ? (
                    <button disabled={pending} onClick={() => { if (confirm(`Donar de baixa ${m.full_name}? No podrà reservar fins que el tornis a donar d'alta.`)) save(m, { active: false }, "Donat de baixa"); }}
                      className="h-11 rounded-xl border border-r5red text-r5red font-semibold">Donar de baixa</button>
                  ) : (
                    <button disabled={pending} onClick={() => save(m, { active: true }, "Tornat a donar d'alta 🎉")}
                      className="h-11 rounded-xl bg-emerald-600 text-white font-semibold">Tornar a donar d&apos;alta</button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {node}
    </div>
  );
}

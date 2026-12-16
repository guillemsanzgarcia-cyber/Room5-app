"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markAction, staffAddAction, staffRemoveAction } from "@/app/actions";
import type { Member, RosterRow } from "@/lib/types";
import { useToast } from "./Toast";

function initials(n: string) {
  return n.replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

export function Roster({ sessionId, rows, members, capacity }: { sessionId: string; rows: RosterRow[]; members: Member[]; capacity: number }) {
  const router = useRouter();
  const { show, node } = useToast();
  const [marks, setMarks] = useState<Record<string, boolean | null>>(() => Object.fromEntries(rows.map((r) => [r.booking_id, r.attended])));
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();

  const here = rows.filter((r) => marks[r.booking_id] === true).length;
  const missing = rows.filter((r) => marks[r.booking_id] === false).length;
  const inClass = new Set(rows.map((r) => r.user_id));
  const found = useMemo(() => {
    const t = q.trim().toLowerCase();
    return members
      .filter((m) => m.active && !inClass.has(m.id) && (!t || m.full_name.toLowerCase().includes(t) || (m.email ?? "").toLowerCase().includes(t)))
      .slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, members, rows]);

  const mark = (id: string, v: boolean) => {
    const next = marks[id] === v ? null : v;
    setMarks((m) => ({ ...m, [id]: next }));
    start(async () => {
      const r = await markAction(id, next);
      if (!r.ok) { setMarks((m) => ({ ...m, [id]: marks[id] })); show(r); }
    });
  };
  const allHere = () => {
    const todo = rows.filter((r) => marks[r.booking_id] == null);
    setMarks((m) => ({ ...m, ...Object.fromEntries(todo.map((r) => [r.booking_id, true])) }));
    start(async () => { for (const r of todo) await markAction(r.booking_id, true); show({ ok: true, message: `${todo.length} marcats com a presents ✔` }); });
  };
  const add = (m: Member) => start(async () => {
    const r = await staffAddAction(m.id, sessionId);
    show(r.ok ? { ok: true, message: `${m.full_name.split(" ")[0]} apuntat ✔` } : r);
    if (r.ok) { setQ(""); router.refresh(); }
  });
  const remove = (r: RosterRow) => {
    if (!confirm(`Treure ${r.full_name} de la classe? Se li tornarà la sessió.`)) return;
    start(async () => { const res = await staffRemoveAction(r.booking_id); show(res); if (res.ok) router.refresh(); });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Resum */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-white rounded-2xl py-3"><div className="font-display font-extrabold text-3xl">{rows.length}<span className="text-base text-muted">/{capacity}</span></div><div className="text-xs text-muted">apuntats</div></div>
        <div className="bg-emerald-50 rounded-2xl py-3"><div className="font-display font-extrabold text-3xl text-emerald-700">{here}</div><div className="text-xs text-emerald-800">han vingut</div></div>
        <div className="bg-rose-50 rounded-2xl py-3"><div className="font-display font-extrabold text-3xl text-r5red">{missing}</div><div className="text-xs text-rose-800">no han vingut</div></div>
      </div>

      <div className="flex gap-2">
        <button onClick={allHere} disabled={pending || rows.every((r) => marks[r.booking_id] != null)}
          className="flex-1 h-12 rounded-2xl bg-emerald-600 text-white font-semibold disabled:opacity-40">✔ Tots presents</button>
        <button onClick={() => setAdding((a) => !a)} className={`flex-1 h-12 rounded-2xl font-semibold ${adding ? "bg-navy text-white" : "bg-white text-navy"}`}>
          {adding ? "Tancar" : "+ Apuntar soci"}
        </button>
      </div>

      {adding && (
        <div className="bg-white rounded-2xl p-3 flex flex-col gap-2">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca per nom o correu…"
            className="h-12 rounded-xl border border-slate-300 px-3 text-base" />
          {found.length === 0 ? <p className="text-sm text-muted px-1">Cap soci trobat.</p> : found.map((m) => (
            <button key={m.id} onClick={() => add(m)} disabled={pending}
              className="flex items-center gap-3 h-12 px-2 rounded-xl hover:bg-bg active:bg-bg text-left">
              <span className="w-9 h-9 rounded-full bg-navy text-white grid place-items-center text-xs font-bold">{initials(m.full_name)}</span>
              <span className="flex-1 font-semibold truncate">{m.full_name}</span>
              <span className="text-r5blue font-bold text-xl">+</span>
            </button>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="bg-white rounded-2xl p-6 text-center text-muted">Encara no hi ha ningú apuntat.</p>
      ) : (
        <ul className="bg-white rounded-2xl divide-y divide-slate-100">
          {rows.map((r) => {
            const v = marks[r.booking_id];
            return (
              <li key={r.booking_id} className="flex items-center gap-3 px-3 py-2.5">
                <span className={`w-10 h-10 shrink-0 rounded-full grid place-items-center text-sm font-bold ${v === true ? "bg-emerald-600 text-white" : v === false ? "bg-r5red text-white" : "bg-bg text-navy"}`}>
                  {initials(r.full_name)}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{r.full_name}</div>
                  <div className="text-xs text-muted truncate">
                    {r.plan_name ?? "Sense tarifa"}{r.used_extra && " · sessió solta"}
                    <button onClick={() => remove(r)} className="ml-2 underline">treure</button>
                  </div>
                </div>
                <button aria-label="Ha vingut" onClick={() => mark(r.booking_id, true)}
                  className={`w-12 h-12 rounded-xl text-xl font-bold ${v === true ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700"}`}>✔</button>
                <button aria-label="No ha vingut" onClick={() => mark(r.booking_id, false)}
                  className={`w-12 h-12 rounded-xl text-xl font-bold ${v === false ? "bg-r5red text-white" : "bg-rose-50 text-r5red"}`}>✕</button>
              </li>
            );
          })}
        </ul>
      )}
      {node}
    </div>
  );
}

"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { bookManyAction, cancelAction, type ActionResult } from "@/app/actions";
import type { Session } from "@/lib/types";

const hm = (iso: string) => new Intl.DateTimeFormat("ca-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Rejilla compacta de franges d'Open Box; en tocar-ne una, tries quanta estona */
export function OpenGrid({ slots }: { slots: Session[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pick, setPick] = useState<number | null>(null);
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const [optimistic, setOptimistic] = useState<Set<string>>(new Set());

  if (!slots.length) return <div className="bg-white rounded-2xl p-6 text-center text-muted">No hi ha Open Box aquest dia.</div>;

  // franges consecutives lliures a partir de la triada
  const chain = (i: number, n: number) => {
    const out: Session[] = [];
    for (let k = i; k < slots.length && out.length < n; k++) {
      const s = slots[k];
      if (out.length && s.starts_at !== out[out.length - 1].ends_at) break;
      if (s.capacity - s.booked <= 0 || s.myBookingId) break;
      out.push(s);
    }
    return out;
  };

  const book = (ids: string[]) => {
    setOptimistic(new Set(ids));
    setPick(null);
    start(async () => {
      const r = await bookManyAction(ids);
      setMsg(r);
      setOptimistic(new Set());
      router.refresh();
    });
  };
  const cancel = (s: Session) => {
    if (new Date(s.starts_at).getTime() - Date.now() < 3600_000 && !confirm("Falta menys d'1 hora: la sessió es descomptarà igualment. Cancel·lar?")) return;
    setPick(null);
    start(async () => { setMsg(await cancelAction(s.myBookingId!)); router.refresh(); });
  };

  const sel = pick != null ? slots[pick] : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-3 text-xs text-muted">
        <span className="flex items-center gap-1"><i className="w-3 h-3 rounded bg-emerald-500" /> Lliure</span>
        <span className="flex items-center gap-1"><i className="w-3 h-3 rounded bg-amber-400" /> Poques places</span>
        <span className="flex items-center gap-1"><i className="w-3 h-3 rounded bg-r5red" /> Ple</span>
        <span className="flex items-center gap-1"><i className="w-3 h-3 rounded bg-r5blue" /> La teva</span>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {slots.map((s, i) => {
          const free = s.capacity - s.booked;
          const mine = !!s.myBookingId || optimistic.has(s.id);
          const bg = mine ? "bg-r5blue text-white" : free <= 0 ? "bg-red-100 text-r5red" : free / s.capacity <= 0.3 ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-800";
          return (
            <button key={s.id} disabled={pending || (!mine && free <= 0)} onClick={() => setPick(i)}
              className={`h-14 rounded-xl font-semibold text-sm flex flex-col items-center justify-center ${bg} ${pick === i ? "ring-2 ring-navy" : ""} disabled:opacity-60`}>
              {hm(s.starts_at)}
              <span className="text-[11px] font-normal">{mine ? "reservat" : free <= 0 ? "ple" : `${free} pl.`}</span>
            </button>
          );
        })}
      </div>
      {msg && <div className={`text-sm ${msg.ok ? "text-emerald-700" : "text-r5red"}`}>{msg.message}</div>}

      {sel && (
        <div className="fixed inset-0 z-30 bg-black/30 flex items-end md:items-center justify-center" onClick={() => setPick(null)}>
          <div className="bg-white w-full md:w-96 rounded-t-3xl md:rounded-3xl p-5 pb-8 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="font-display font-bold text-2xl uppercase">Open Box · {hm(sel.starts_at)}</div>
            {sel.myBookingId ? (
              <>
                <p className="text-sm text-muted">Tens aquesta franja reservada.</p>
                <button onClick={() => cancel(sel)} className="h-12 rounded-xl bg-slate-100 font-semibold">Cancel·lar aquesta franja</button>
              </>
            ) : (
              <>
                <p className="text-sm text-muted">Quanta estona vols entrenar? Cada 30 min compta com 1 sessió.</p>
                {[1, 2, 3].map((n) => {
                  const c = chain(pick!, n);
                  const ok = c.length === n;
                  return (
                    <button key={n} disabled={!ok} onClick={() => book(c.map((x) => x.id))}
                      className="h-12 rounded-xl bg-r5red text-white font-semibold disabled:bg-slate-200 disabled:text-muted">
                      {n * 30 === 30 ? "30 min" : n === 2 ? "1 hora" : "1 h 30"} · {hm(sel.starts_at)}–{ok ? hm(c[c.length - 1].ends_at) : "no disponible"}
                    </button>
                  );
                })}
              </>
            )}
            <button onClick={() => setPick(null)} className="text-sm text-muted">Tancar</button>
          </div>
        </div>
      )}
    </div>
  );
}

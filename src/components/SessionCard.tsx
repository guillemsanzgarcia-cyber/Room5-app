"use client";
import { useState, useTransition } from "react";
import { bookAction, cancelAction } from "@/app/actions";
import type { Session } from "@/lib/types";

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("ca-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function SessionCard({ s, showDay = false }: { s: Session; showDay?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const free = s.capacity - s.booked;
  const past = new Date(s.starts_at).getTime() <= Date.now();
  const mine = !!s.myBookingId;
  const lateCancel = mine && new Date(s.starts_at).getTime() - Date.now() < 3600_000;

  const act = () =>
    start(async () => {
      if (mine) {
        if (lateCancel && !confirm("Falta menys d'1 hora: si cancel·les, la sessió es descompta igualment. Vols cancel·lar?")) return;
        setMsg(await cancelAction(s.myBookingId!));
      } else {
        setMsg(await bookAction(s.id));
      }
    });

  return (
    <div className={`bg-white rounded-2xl p-4 flex items-center gap-4 border-2 ${mine ? "border-r5blue" : "border-transparent"} ${past ? "opacity-50" : ""}`}>
      <div className="w-1.5 self-stretch rounded-full" style={{ background: s.color }} />
      <div className="w-16 shrink-0">
        {showDay && (
          <div className="text-xs text-muted first-letter:uppercase">
            {new Intl.DateTimeFormat("ca-ES", { timeZone: "Europe/Madrid", weekday: "short", day: "numeric" }).format(new Date(s.starts_at))}
          </div>
        )}
        <div className="font-display font-bold text-2xl leading-none">{fmt(s.starts_at)}</div>
        <div className="text-xs text-muted">{fmt(s.ends_at)}</div>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold">{s.class_name}</div>
        <div className="text-sm text-muted">
          {s.space}{s.kind === "lliure" ? " · entrenament lliure" : ""}{s.coach ? ` · ${s.coach}` : ""}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 w-24 rounded-full bg-slate-200 overflow-hidden">
            <div className="h-full" style={{ width: `${(s.booked / s.capacity) * 100}%`, background: free === 0 ? "#D42A33" : s.color }} />
          </div>
          <span className="text-xs text-muted">{free === 0 ? "Plena" : `${free} places lliures`}</span>
        </div>
        {msg && <div className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-r5red"}`}>{msg.message}</div>}
      </div>
      {!past && (
        <button onClick={act} disabled={pending || (!mine && free === 0)}
          className={`shrink-0 h-11 px-4 rounded-xl font-semibold text-sm disabled:opacity-40 ${mine ? "bg-slate-100 text-navy" : "bg-r5red text-white"}`}>
          {pending ? "..." : mine ? "Cancel·lar" : free === 0 ? "Plena" : "Reservar"}
        </button>
      )}
    </div>
  );
}

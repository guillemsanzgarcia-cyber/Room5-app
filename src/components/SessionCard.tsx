"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { bookAction, cancelAction, joinWaitlistAction, leaveWaitlistAction, peopleAction } from "@/app/actions";
import type { Session } from "@/lib/types";

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("ca-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Verd: moltes places · groc: poques · vermell: plena */
function seatColor(free: number, cap: number) {
  if (free <= 0) return "#D42A33";
  if (free / cap <= 0.25) return "#E0A100";
  return "#2E9E6B";
}

export function SessionCard({ s, showDay = false }: { s: Session; showDay?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [people, setPeople] = useState<string[] | null>(null);
  const [opt, setOpt] = useState<null | "in" | "out">(null); // resposta immediata abans que contesti el servidor
  const router = useRouter();
  const free = s.capacity - s.booked - (opt === "in" ? 1 : 0) + (opt === "out" ? 1 : 0);
  const startMs = new Date(s.starts_at).getTime();
  const past = startMs <= Date.now();
  const mine = opt === "in" ? true : opt === "out" ? false : !!s.myBookingId;
  const lateCancel = mine && startMs - Date.now() < 3600_000;
  const canWait = !mine && free <= 0 && startMs - Date.now() >= 3600_000;
  const color = seatColor(free, s.capacity);

  const act = () =>
    start(async () => {
      if (mine) {
        if (lateCancel && !confirm("Falta menys d'1 hora: si cancel·les, la sessió es descompta igualment. Vols cancel·lar?")) return;
        setOpt("out");
        const r = await cancelAction(s.myBookingId!);
        setMsg(r); if (!r.ok) setOpt(null);
      } else if (s.myWait) {
        setMsg(await leaveWaitlistAction(s.id));
      } else if (free <= 0) {
        setMsg(await joinWaitlistAction(s.id));
      } else {
        setOpt("in");
        const r = await bookAction(s.id);
        setMsg(r); if (!r.ok) setOpt(null);
      }
      router.refresh();
    });

  const togglePeople = () =>
    start(async () => { setPeople(people ? null : await peopleAction(s.id)); });

  let label = "Reservar", style = "bg-r5red text-white";
  if (mine) { label = "Cancel·lar"; style = "bg-slate-100 text-navy"; }
  else if (s.myWait) { label = `En espera #${s.myWait}`; style = "bg-amber-100 text-amber-900"; }
  else if (free <= 0) { label = canWait ? "Llista d'espera" : "Plena"; style = "bg-navy text-white"; }

  return (
    <div key={s.myBookingId ?? "none"} className={`bg-white rounded-2xl p-4 border-2 ${mine ? "border-r5blue" : "border-transparent"} ${past ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-4">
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
            {s.space === "Open Box" ? "Entrenament lliure" : s.space}{s.coach ? ` · ${s.coach}` : ""}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 w-12 shrink-0 rounded-full bg-slate-200 overflow-hidden">
              <div className="h-full" style={{ width: `${Math.min(100, (s.booked / s.capacity) * 100)}%`, background: color }} />
            </div>
            <span className="text-xs font-semibold whitespace-nowrap" style={{ color }}>
              {free <= 0 ? (s.waiting ? `Plena · ${s.waiting} en espera` : "Plena") : `${free} ${free === 1 ? "plaça" : "places"}`}
            </span>
          </div>
        </div>
        {!past && (
          <button onClick={act} disabled={pending || (!mine && !s.myWait && free <= 0 && !canWait)}
            className={`shrink-0 h-11 px-3 rounded-xl font-semibold text-sm disabled:opacity-40 ${style}`}>
            {pending ? "..." : label}
          </button>
        )}
      </div>
      {(s.booked > 0 || msg) && (
        <div className="pl-[5.5rem] mt-2 text-sm">
          {msg && <div className={msg.ok ? "text-emerald-700" : "text-r5red"}>{msg.message}</div>}
          {s.booked > 0 && (
            <button onClick={togglePeople} className="text-r5blue text-sm font-semibold py-3 -my-2 pr-4">{people ? "Amagar" : "Qui hi va?"}</button>
          )}
          {people && <div className="text-xs text-muted mt-1">{people.length ? people.join(", ") : "Encara ningú des de l'app."}</div>}
        </div>
      )}
    </div>
  );
}

"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  cancelSessionInline, copyPrevWeekInline, openWeekInline, restoreSessionInline, saveSessionInline, type ActionResult,
} from "@/app/actions";
import type { ClassType } from "@/lib/types";

export type CalSession = {
  id: string; day: string; startMin: number; endMin: number; class_type_id: string; name: string; title: string | null;
  color: string; space: string; capacity: number; booked: number; cancelled: boolean; kind: "dirigida" | "lliure";
};
type Day = { iso: string; short: string; num: number; long: string };

const DAY_START = 7 * 60, DAY_END = 21 * 60 + 30, PX = 1.15; // píxels per minut
const SPACES = ["Principal", "Pista A", "Pista B", "Open Box"];
/** Col·loca les classes que se solapen una al costat de l'altra (com un calendari) */
function pack(list: CalSession[]) {
  const sorted = [...list].sort((a, b) => a.startMin - b.startMin || a.space.localeCompare(b.space));
  const out: { s: CalSession; col: number; cols: number }[] = [];
  let cluster: { s: CalSession; col: number }[] = [], ends: number[] = [], clusterEnd = -1;
  const flush = () => { for (const c of cluster) out.push({ ...c, cols: ends.length }); cluster = []; ends = []; };
  for (const s of sorted) {
    if (s.startMin >= clusterEnd) { flush(); clusterEnd = -1; }
    let col = ends.findIndex((e) => e <= s.startMin);
    if (col < 0) { col = ends.length; ends.push(0); }
    ends[col] = s.endMin;
    cluster.push({ s, col });
    clusterEnd = Math.max(clusterEnd, s.endMin);
  }
  flush();
  return out;
}

const t2s = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const s2t = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

type Draft = { id: string | null; day: string; start: string; end: string; class_type_id: string; title: string; space: string; capacity: number; booked: number; cancelled: boolean };

export function WeekCalendar({ days, sessions, types, monday, prevHref, nextHref, weekLabel, today }: {
  days: Day[]; sessions: CalSession[]; types: ClassType[]; monday: string; prevHref: string; nextHref: string; weekLabel: string; today: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [showOpen, setShowOpen] = useState(false);
  const [mobileDay, setMobileDay] = useState(days.find((d) => d.iso >= today)?.iso ?? days[0].iso);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toast, setToast] = useState<ActionResult | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, CalSession[]>();
    for (const s of sessions) m.set(s.day, [...(m.get(s.day) ?? []), s]);
    return m;
  }, [sessions]);
  const activeCount = sessions.filter((s) => !s.cancelled).length;

  const run = (fn: () => Promise<ActionResult>, close = true) =>
    start(async () => {
      const r = await fn();
      setToast(r);
      if (r.ok) { if (close) setDraft(null); router.refresh(); }
      setTimeout(() => setToast(null), 4000);
    });

  const openSession = (s: CalSession) =>
    setDraft({ id: s.id, day: s.day, start: t2s(s.startMin), end: t2s(s.endMin), class_type_id: s.class_type_id, title: s.title ?? "", space: s.space, capacity: s.capacity, booked: s.booked, cancelled: s.cancelled });

  const openEmpty = (day: string, e: React.MouseEvent<HTMLDivElement>) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const m = Math.max(DAY_START, Math.min(DAY_END - 60, DAY_START + Math.round(y / PX / 15) * 15));
    setDraft({ id: null, day, start: t2s(m), end: t2s(m + 60), class_type_id: "wod", title: "", space: "Principal", capacity: 12, booked: 0, cancelled: false });
  };

  const hours = Array.from({ length: 15 }, (_, i) => i + 7);

  return (
    <div className="wide-page flex flex-col gap-3">
      {/* Barra superior */}
      <h1 className="font-display font-extrabold text-4xl uppercase">Horari</h1>
      <div className="flex items-center gap-2">
        <Link href={prevHref} className="h-10 w-10 grid place-items-center bg-white rounded-xl" aria-label="Setmana anterior">←</Link>
        <div className="font-semibold text-sm px-1 flex-1 md:flex-none text-center">{weekLabel}</div>
        <Link href={nextHref} className="h-10 w-10 grid place-items-center bg-white rounded-xl" aria-label="Setmana següent">→</Link>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button onClick={() => setDraft({ id: null, day: mobileDay, start: "10:00", end: "11:00", class_type_id: "event", title: "", space: "Principal", capacity: 12, booked: 0, cancelled: false })}
          className="h-10 px-4 rounded-xl bg-r5red text-white font-semibold">+ Afegir classe</button>
        {activeCount === 0 && (
          <button disabled={pending} onClick={() => run(() => openWeekInline(monday), false)} className="h-10 px-4 rounded-xl bg-navy text-white font-semibold">Obrir amb l&apos;horari habitual</button>
        )}
        <button disabled={pending} onClick={() => { if (confirm("Copiar a aquesta setmana les classes de la setmana anterior? Només s'afegeixen on hi ha forat.")) run(() => copyPrevWeekInline(monday), false); }}
          className="h-10 px-4 rounded-xl bg-white font-semibold">Copiar setmana anterior</button>
        <label className="h-10 px-3 rounded-xl bg-white font-semibold flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={showOpen} onChange={(e) => setShowOpen(e.target.checked)} className="accent-r5red" /> Veure Open Box
        </label>
        <span className="text-muted text-xs">Toca una classe per canviar-la, o un forat buit per afegir-ne una.</span>
      </div>

      {/* Mòbil: triar dia */}
      <div className="md:hidden flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        {days.map((d) => (
          <button key={d.iso} onClick={() => setMobileDay(d.iso)}
            className={`shrink-0 w-14 py-2 rounded-2xl text-center ${d.iso === mobileDay ? "bg-navy text-white" : "bg-white"}`}>
            <div className="text-[11px] uppercase opacity-70">{d.short}</div>
            <div className="font-display font-bold text-2xl leading-tight">{d.num}</div>
          </button>
        ))}
      </div>

      {/* Calendari */}
      <div className="bg-white rounded-2xl p-2 md:p-3 overflow-x-auto">
        <div className="flex min-w-0">
          {/* Eix d'hores */}
          <div className="w-10 shrink-0 pt-12 relative" style={{ height: (DAY_END - DAY_START) * PX + 48 }}>
            {hours.map((h) => (
              <div key={h} className="absolute right-1 text-[11px] text-muted -translate-y-1/2" style={{ top: 48 + (h * 60 - DAY_START) * PX }}>{h}:00</div>
            ))}
          </div>
          {days.map((d) => {
            const list = byDay.get(d.iso) ?? [];
            const opens = list.filter((s) => s.kind === "lliure" && !s.cancelled);
            return (
              <div key={d.iso} className={`flex-1 min-w-0 border-l border-slate-100 ${d.iso === mobileDay ? "" : "hidden md:block"}`}>
                <div className={`h-12 px-1 text-center ${d.iso === today ? "text-r5red" : ""}`}>
                  <div className="font-semibold text-sm first-letter:uppercase">{d.long}</div>
                  <div className="text-[11px] text-muted truncate">{opens.length ? `Open Box ${t2s(Math.min(...opens.map((o) => o.startMin)))}–${t2s(Math.max(...opens.map((o) => o.endMin)))}` : "—"}</div>
                </div>
                <div className="flex relative" style={{ height: (DAY_END - DAY_START) * PX }}>
                  {/* línies d'hora */}
                  {hours.map((h) => <div key={h} className="absolute inset-x-0 border-t border-slate-100" style={{ top: (h * 60 - DAY_START) * PX }} />)}
                  <div className="absolute inset-0 cursor-copy" title="Toca per afegir una classe" onClick={(e) => openEmpty(d.iso, e)} />
                  {[
                    ...(showOpen ? list.filter((s) => s.kind === "lliure").map((s) => ({ s, col: 0, cols: 1, x0: 0, w: 22 })) : []),
                    ...pack(list.filter((s) => s.kind !== "lliure")).map((p) => ({ ...p, x0: showOpen ? 22 : 0, w: showOpen ? 78 : 100 })),
                  ].map(({ s, col, cols, x0, w }) => {
                    const selected = draft?.id === s.id;
                    const h = (s.endMin - s.startMin) * PX;
                    return (
                      <button key={s.id} onClick={() => openSession(s)}
                        className={`absolute rounded-md text-left px-1.5 py-0.5 overflow-hidden leading-tight border-l-4 hover:brightness-95 ${selected ? "ring-2 ring-navy z-10" : ""} ${s.cancelled ? "opacity-50 line-through bg-slate-100" : ""}`}
                        style={{ top: (s.startMin - DAY_START) * PX + 1, height: Math.max(16, h - 2), left: `calc(${x0 + (col / cols) * w}% + 2px)`, width: `calc(${w / cols}% - 4px)`,
                          borderColor: s.color, background: s.cancelled ? undefined : s.color + "26" }}>
                        <div className="text-[11px] font-semibold truncate">{s.kind === "lliure" ? (s.booked ? `${s.booked}` : "·") : s.name}</div>
                        {h >= 40 && <div className="text-[10px] text-muted truncate">{t2s(s.startMin)} · {s.cancelled ? "anul·lada" : `${s.booked}/${s.capacity}`}</div>}
                        {h >= 58 && cols <= 2 && <div className="text-[10px] text-muted truncate">{s.space}</div>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        
      </div>

      {/* Panell d'edició */}
      {draft && (
        <div className="fixed inset-0 z-30 bg-black/20 md:bg-transparent md:pointer-events-none" onClick={() => setDraft(null)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(() => saveSessionInline(draft.id, fd)); }}
            className="pointer-events-auto absolute bottom-0 inset-x-0 md:inset-x-auto md:right-4 md:top-4 md:bottom-4 md:w-96 bg-white rounded-t-3xl md:rounded-3xl shadow-2xl p-5 flex flex-col gap-3 overflow-y-auto max-h-[85dvh] md:max-h-none">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-2xl uppercase">{draft.id ? "Editar classe" : "Nova classe"}</h2>
              <button type="button" onClick={() => setDraft(null)} className="h-9 w-9 rounded-full bg-slate-100" aria-label="Tancar">✕</button>
            </div>
            {draft.cancelled && <div className="bg-red-50 text-r5red rounded-xl p-2 text-sm font-semibold">Aquesta classe està anul·lada.</div>}
            <DraftFields key={(draft.id ?? "new") + draft.day + draft.start + draft.space} d={draft} types={types} />
            {draft.id && <p className="text-xs text-muted">{draft.booked} apuntats. Si canvies l&apos;hora, es mantenen apuntats.</p>}
            <button disabled={pending} className="h-12 rounded-xl bg-navy text-white font-semibold">{pending ? "Desant..." : draft.id ? "Desar canvis" : "Afegir"}</button>
            {draft.id && (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={pending}
                  onClick={(e) => { const fd = new FormData(e.currentTarget.form!); setDraft(null); run(() => saveSessionInline(null, fd)); }}
                  className="h-11 rounded-xl bg-slate-100 font-semibold text-sm" title="Crea una còpia amb les dades del formulari (canvia el dia o l'hora abans)">
                  Duplicar
                </button>
                {draft.cancelled ? (
                  <button type="button" disabled={pending} onClick={() => run(() => restoreSessionInline(draft.id!))} className="h-11 rounded-xl bg-slate-100 font-semibold text-sm">Recuperar</button>
                ) : (
                  <button type="button" disabled={pending}
                    onClick={() => { if (confirm(`Anul·lar aquesta classe?${draft.booked ? ` Es tornarà la sessió a ${draft.booked} persones.` : ""}`)) run(() => cancelSessionInline(draft.id!)); }}
                    className="h-11 rounded-xl bg-r5red text-white font-semibold text-sm">Anul·lar</button>
                )}
              </div>
            )}
            {draft.id && <Link href={`/admin/classes/${draft.id}`} className="text-xs text-r5blue text-center">Veure qui hi ha apuntat →</Link>}
          </form>
        </div>
      )}

      {toast && (
        <div className={`fixed z-40 bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 px-4 py-3 rounded-xl text-sm font-semibold shadow-lg ${toast.ok ? "bg-navy text-white" : "bg-r5red text-white"}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}

function DraftFields({ d, types }: { d: Draft; types: ClassType[] }) {
  const input = "mt-1 w-full h-11 rounded-xl border border-slate-300 px-3 bg-white";
  const [type, setType] = useState(d.class_type_id);
  const [startT, setStartT] = useState(d.start);
  const [endT, setEndT] = useState(d.end);
  const [cap, setCap] = useState(d.capacity);
  const [space, setSpace] = useState(d.space);
  const onType = (v: string) => {
    setType(v);
    if (v === "open") { setSpace("Open Box"); setCap(10); setEndT(t2s(s2t(startT) + 30)); }
    else if (space === "Open Box") { setSpace("Principal"); setCap(v === "teamwod" ? 20 : 12); setEndT(t2s(s2t(startT) + 60)); }
  };
  const onStart = (v: string) => { const dur = s2t(endT) - s2t(startT); setStartT(v); if (v) setEndT(t2s(s2t(v) + (dur > 0 ? dur : 60))); };
  return (
    <>
      <label className="text-sm font-semibold">Tipus
        <select name="class_type_id" value={type} onChange={(e) => onType(e.target.value)} className={input}>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">Dia
        <input type="date" name="day" defaultValue={d.day} required className={input} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">Inici
          <input type="time" name="start" value={startT} onChange={(e) => onStart(e.target.value)} step={300} required className={input} />
        </label>
        <label className="text-sm font-semibold">Final
          <input type="time" name="end" value={endT} onChange={(e) => setEndT(e.target.value)} step={300} required className={input} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">Espai
          <select name="space" value={space} onChange={(e) => setSpace(e.target.value)} className={input}>
            {SPACES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Places
          <input type="number" name="capacity" min={1} max={60} value={cap} onChange={(e) => setCap(Number(e.target.value))} required className={input} />
        </label>
      </div>
      <label className="text-sm font-semibold">Nom especial <span className="font-normal text-muted">(opcional)</span>
        <input name="title" defaultValue={d.title} placeholder="p. ex. Room5 Hybrid Race" className={input} />
      </label>
    </>
  );
}

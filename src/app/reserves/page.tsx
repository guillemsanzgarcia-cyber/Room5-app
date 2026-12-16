import Link from "next/link";
import { DayStrip } from "@/components/DayStrip";
import { OpenGrid } from "@/components/OpenGrid";
import { SessionCard } from "@/components/SessionCard";
import { getClassTypes, getSessions } from "@/lib/repo";
import { addDays, dayLabel, madridDate, weekday } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function Reserves({ searchParams }: { searchParams: Promise<{ day?: string; type?: string; tab?: string }> }) {
  const sp = await searchParams;
  const now = Date.now();
  let day = sp.day ?? madridDate();
  let sessions = (await getSessions(day)).filter((s) => new Date(s.ends_at).getTime() > now);
  // si avui ja no queda res, obrim el dia següent amb classes
  if (!sp.day && sessions.length === 0) {
    for (let i = 1; i <= 3 && sessions.length === 0; i++) {
      day = addDays(madridDate(), i);
      if (weekday(day) === 7) continue;
      sessions = await getSessions(day);
    }
  }
  const types = await getClassTypes();
  const tab = sp.tab === "open" ? "open" : "classes";
  const classes = sessions.filter((s) => s.kind !== "lliure");
  const opens = sessions.filter((s) => s.kind === "lliure");
  const shown = sp.type ? classes.filter((s) => s.class_type_id === sp.type) : classes;
  const present = types.filter((t) => classes.some((s) => s.class_type_id === t.id));
  const q = (o: Record<string, string | undefined>) => "/reserves?" + new URLSearchParams(Object.entries({ day, ...o }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-extrabold text-4xl uppercase">Reserves</h1>
      <DayStrip selected={day} base="/reserves" extra={tab === "open" ? "&tab=open" : ""} />
      <div className="grid grid-cols-2 bg-white rounded-2xl p-1">
        <Link href={q({})} className={`h-11 grid place-items-center rounded-xl font-semibold ${tab === "classes" ? "bg-navy text-white" : ""}`}>Classes ({classes.length})</Link>
        <Link href={q({ tab: "open" })} className={`h-11 grid place-items-center rounded-xl font-semibold ${tab === "open" ? "bg-navy text-white" : ""}`}>Open Box ({opens.length})</Link>
      </div>
      <h2 className="font-semibold first-letter:uppercase text-muted">{dayLabel(day)}</h2>

      {tab === "open" ? (
        <OpenGrid slots={opens} />
      ) : (
        <>
          {present.length > 1 && (
            <div className="relative -mx-4">
              <div className="flex gap-2 overflow-x-auto no-scrollbar px-4">
                <Link href={q({})} className={`shrink-0 px-3 h-10 grid place-items-center rounded-full text-sm font-semibold ${!sp.type ? "bg-navy text-white" : "bg-white"}`}>Totes</Link>
                {present.map((t) => (
                  <Link key={t.id} href={q({ type: t.id })}
                    className={`shrink-0 px-3 h-10 flex items-center gap-2 rounded-full text-sm font-semibold ${sp.type === t.id ? "bg-navy text-white" : "bg-white"}`}>
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: t.color }} />{t.name}
                  </Link>
                ))}
                <span className="shrink-0 w-6" />
              </div>
              <div className="pointer-events-none absolute right-0 top-0 h-full w-8 bg-gradient-to-l from-bg" />
            </div>
          )}
          {shown.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-muted">No queden classes aquest dia.</div>
          ) : (
            <div className="flex flex-col gap-3">{shown.map((s) => <SessionCard key={s.id} s={s} />)}</div>
          )}
        </>
      )}
      <p className="text-xs text-muted text-center">Cancel·lació gratuïta fins 1 hora abans. Després es descompta la sessió.</p>
    </div>
  );
}

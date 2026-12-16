import Link from "next/link";
import { DayStrip } from "@/components/DayStrip";
import { SessionCard } from "@/components/SessionCard";
import { getClassTypes, getSessions } from "@/lib/repo";
import { dayLabel, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function Reserves({ searchParams }: { searchParams: Promise<{ day?: string; type?: string }> }) {
  const sp = await searchParams;
  const day = sp.day ?? madridDate();
  const [sessions, types] = await Promise.all([getSessions(day), getClassTypes()]);
  const shown = sp.type ? sessions.filter((s) => s.class_type_id === sp.type) : sessions;
  const present = types.filter((t) => sessions.some((s) => s.class_type_id === t.id));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-extrabold text-4xl uppercase">Reserves</h1>
      <DayStrip selected={day} base="/reserves" />
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        <Link href={`/reserves?day=${day}`} className={`shrink-0 px-3 h-9 grid place-items-center rounded-full text-sm font-semibold ${!sp.type ? "bg-navy text-white" : "bg-white"}`}>Totes</Link>
        {present.map((t) => (
          <Link key={t.id} href={`/reserves?day=${day}&type=${t.id}`}
            className={`shrink-0 px-3 h-9 flex items-center gap-2 rounded-full text-sm font-semibold ${sp.type === t.id ? "bg-navy text-white" : "bg-white"}`}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: t.color }} />{t.name}
          </Link>
        ))}
      </div>
      <h2 className="font-semibold first-letter:uppercase text-muted">{dayLabel(day)}</h2>
      {shown.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 text-center text-muted">No hi ha classes aquest dia.</div>
      ) : (
        <div className="flex flex-col gap-3">{shown.map((s) => <SessionCard key={s.id} s={s} />)}</div>
      )}
      <p className="text-xs text-muted text-center">Cancel·lació gratuïta fins 1 hora abans. Després es descompta la sessió.</p>
    </div>
  );
}

import Link from "next/link";
import { getAttendees, getSessions } from "@/lib/repo";
import { dayLabel, hhmm, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const today = madridDate();
  const sessions = await getSessions(today);
  const withPeople = await Promise.all(sessions.map(async (s) => ({ s, people: await getAttendees(s.id) })));
  const total = sessions.reduce((a, s) => a + s.booked, 0);
  const cap = sessions.reduce((a, s) => a + s.capacity, 0);

  return (
    <>
      <h1 className="font-display font-extrabold text-4xl uppercase">Avui</h1>
      <p className="text-muted first-letter:uppercase -mt-3">{dayLabel(today)}</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Reserves</div><div className="font-display font-extrabold text-3xl">{total}</div></div>
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Ocupació</div><div className="font-display font-extrabold text-3xl">{cap ? Math.round((total / cap) * 100) : 0}%</div></div>
      </div>
      <div className="flex flex-col gap-3">
        {withPeople.map(({ s, people }) => (
          <details key={s.id} className="bg-white rounded-2xl p-4">
            <summary className="flex items-center gap-3 cursor-pointer list-none">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
              <span className="font-display font-bold text-xl w-14">{hhmm(s.starts_at)}</span>
              <span className="flex-1 font-semibold">{s.class_name} <span className="text-muted font-normal text-sm">· {s.space}</span></span>
              <span className={`text-sm font-semibold ${s.booked >= s.capacity ? "text-r5red" : ""}`}>{s.booked}/{s.capacity}</span>
            </summary>
            <div className="mt-3 text-sm text-muted">
              {people.length ? people.join(", ") : "Cap reserva feta des de l'app encara."}
            </div>
            <Link href={`/entrenador/classe/${s.id}`} className="mt-3 inline-grid place-items-center h-10 px-4 rounded-xl bg-navy text-white text-sm font-semibold">Passar llista →</Link>
          </details>
        ))}
      </div>
    </>
  );
}

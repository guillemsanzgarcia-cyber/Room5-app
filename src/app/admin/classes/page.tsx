import { generateWeekAction } from "@/app/actions";
import { getSessions } from "@/lib/repo";
import { addDays, dayLabel, hhmm, madridDate, mondayOf } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminClasses({ searchParams }: { searchParams: Promise<{ week?: string; created?: string; error?: string }> }) {
  const sp = await searchParams;
  const monday = sp.week ?? mondayOf(madridDate());
  const sessions = await getSessions(monday, 7);
  const days = Array.from({ length: 6 }, (_, i) => addDays(monday, i));

  return (
    <>
      <h1 className="font-display font-extrabold text-4xl uppercase">Horari</h1>
      <div className="flex items-center gap-2">
        <a href={`/admin/classes?week=${addDays(monday, -7)}`} className="h-10 px-3 grid place-items-center bg-white rounded-xl">←</a>
        <div className="flex-1 text-center font-semibold">Setmana del {dayLabel(monday, { day: "numeric", month: "long" })}</div>
        <a href={`/admin/classes?week=${addDays(monday, 7)}`} className="h-10 px-3 grid place-items-center bg-white rounded-xl">→</a>
      </div>
      {sp.created && <div className="bg-emerald-50 text-emerald-800 rounded-xl p-3 text-sm">{sp.created} classes creades.</div>}
      {sp.error && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm">{sp.error}</div>}
      {sessions.length === 0 && (
        <form action={generateWeekAction} className="bg-white rounded-2xl p-5 flex flex-col gap-3 items-start">
          <p className="text-sm">Aquesta setmana encara no té classes obertes a reserva.</p>
          <input type="hidden" name="monday" value={monday} />
          <button className="h-11 px-4 rounded-xl bg-r5red text-white font-semibold">Obrir la setmana amb l&apos;horari habitual</button>
        </form>
      )}
      <div className="grid md:grid-cols-3 gap-3">
        {days.map((d) => {
          const list = sessions.filter((s) => madridDate(new Date(s.starts_at)) === d);
          return (
            <div key={d} className="bg-white rounded-2xl p-4">
              <div className="font-semibold first-letter:uppercase mb-2">{dayLabel(d, { weekday: "long", day: "numeric" })}</div>
              {list.length === 0 ? <div className="text-sm text-muted">—</div> : list.map((s) => (
                <div key={s.id} className="flex items-center gap-2 text-sm py-1">
                  <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                  <span className="w-11 font-semibold">{hhmm(s.starts_at)}</span>
                  <span className="flex-1">{s.class_name}</span>
                  <span className="text-muted">{s.booked}/{s.capacity}</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

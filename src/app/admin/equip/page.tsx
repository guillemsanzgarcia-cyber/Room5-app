import { ClockButton } from "@/components/coach/ClockButton";
import { getClocks } from "@/lib/repo";
import { dayLabel, hhmm, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

function dur(a: string, b: string | null) {
  const m = Math.round(((b ? new Date(b).getTime() : Date.now()) - new Date(a).getTime()) / 60000);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

export default async function TeamClock() {
  const { mine, list } = await getClocks();
  const byDay = new Map<string, typeof list>();
  for (const c of list) {
    const d = madridDate(new Date(c.in_at));
    byDay.set(d, [...(byDay.get(d) ?? []), c]);
  }
  return (
    <>
      <div>
        <h1 className="font-display font-extrabold text-4xl uppercase">Equip</h1>
        <p className="text-sm text-muted">Fitxatges dels últims 7 dies</p>
      </div>
      <div className="bg-navy rounded-3xl p-4"><ClockButton openSince={mine?.in_at ?? null} /></div>
      {list.length === 0 && <p className="bg-white rounded-2xl p-6 text-center text-muted">Encara no ha fitxat ningú.</p>}
      {[...byDay.entries()].map(([d, rows]) => (
        <section key={d} className="bg-white rounded-2xl p-4">
          <h2 className="font-semibold first-letter:uppercase">{dayLabel(d)}</h2>
          <ul className="mt-2 divide-y divide-slate-100">
            {rows.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1 font-semibold truncate">{c.name}</span>
                <span className="text-muted">{hhmm(c.in_at)}–{c.out_at ? hhmm(c.out_at) : "ara"}</span>
                <span className={`w-16 text-right font-bold ${c.out_at ? "" : "text-emerald-600"}`}>{dur(c.in_at, c.out_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

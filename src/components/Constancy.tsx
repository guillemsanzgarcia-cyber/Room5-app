import type { Stats } from "@/lib/types";

/** Barra d'entrenaments del mes, ratxa setmanal i insígnies Club 8 / Club 12 */
export function Constancy({ st }: { st: Stats }) {
  const target = st.monthTarget ?? 12;
  const pct = Math.min(100, (st.monthVisits / target) * 100);
  const badges = [
    { n: 8, label: "Club 8" },
    { n: 12, label: "Club 12" },
  ];
  const next = badges.find((b) => st.monthVisits < b.n);
  return (
    <section className="bg-white rounded-3xl p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display font-bold text-2xl uppercase">El teu mes</h2>
        <div className="text-sm text-muted">{st.weekStreak > 0 ? `🔥 ${st.weekStreak} ${st.weekStreak === 1 ? "setmana" : "setmanes"} seguides` : "Comença la ratxa aquesta setmana"}</div>
      </div>
      <div className="mt-3 flex items-end gap-2">
        <span className="font-display font-extrabold text-5xl leading-none">{st.monthVisits}</span>
        <span className="text-muted pb-1">{st.monthTarget != null ? `de ${target} entrenos` : "entrenos aquest mes"}</span>
      </div>
      <div className="mt-3 h-3 rounded-full bg-slate-100 overflow-hidden relative">
        <div className="h-full rounded-full bg-gradient-to-r from-r5blue to-r5red transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {badges.map((b) => {
          const got = st.monthVisits >= b.n;
          return (
            <span key={b.n} className={`px-3 h-8 grid place-items-center rounded-full text-xs font-bold ${got ? "bg-navy text-white" : "bg-slate-100 text-muted"}`}>
              {got ? "🏅 " : ""}{b.label}
            </span>
          );
        })}
        {next && <span className="text-xs text-muted self-center">Et falten {next.n - st.monthVisits} per al {next.label}</span>}
      </div>
    </section>
  );
}

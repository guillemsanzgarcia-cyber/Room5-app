import Link from "next/link";
import { addPrAction, deletePrAction } from "@/app/actions";
import { getPrs } from "@/lib/repo";
import { madridDate } from "@/lib/time";
import type { Pr } from "@/lib/types";

export const dynamic = "force-dynamic";

const LIFTS = ["Back squat", "Front squat", "Deadlift", "Clean", "Clean & jerk", "Snatch", "Power clean", "Power snatch", "Strict press", "Push press", "Bench press", "Thruster"];
const BENCHMARKS = ["Fran", "Grace", "Isabel", "Helen", "Cindy", "Murph", "Annie", "Karen", "Diane", "DT", "Pull-ups màxims", "Double unders màxims"];

const fmtVal = (p: Pick<Pr, "value" | "unit">) =>
  p.unit === "temps" ? `${Math.floor(p.value / 60)}:${String(Math.round(p.value % 60)).padStart(2, "0")}` : `${p.value} ${p.unit === "kg" ? "kg" : "reps"}`;

export default async function Marques({ searchParams }: { searchParams: Promise<{ pr?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const prs = await getPrs();
  const groups = new Map<string, Pr[]>();
  for (const p of prs) {
    const k = `${p.exercise}|${p.unit}`;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const list = [...groups.values()].map((g) => {
    const best = g.reduce((a, b) => (g[0].unit === "temps" ? (b.value < a.value ? b : a) : b.value > a.value ? b : a));
    return { exercise: g[0].exercise, unit: g[0].unit, best, history: g };
  }).sort((a, b) => b.best.day.localeCompare(a.best.day));

  return (
    <div className="flex flex-col gap-4">
      <Link href="/perfil" className="text-r5blue text-sm font-semibold">← Perfil</Link>
      <h1 className="font-display font-extrabold text-4xl uppercase">Les meves marques</h1>
      {sp.pr && <div className="bg-gradient-to-r from-r5blue to-r5red text-white rounded-2xl p-4 font-semibold">🎉 Nou rècord personal a {sp.pr}! Bona feina!</div>}
      {sp.ok && <div className="bg-emerald-50 text-emerald-800 rounded-xl p-3 text-sm">Marca desada ✔</div>}
      {sp.error && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm">{sp.error}</div>}

      <form action={addPrAction} className="bg-white rounded-2xl p-4 grid grid-cols-2 gap-2">
        <input name="exercise" list="exercicis" required placeholder="Exercici o benchmark" className="col-span-2 h-11 rounded-xl border border-slate-300 px-3" />
        <datalist id="exercicis">{[...LIFTS, ...BENCHMARKS].map((e) => <option key={e} value={e} />)}</datalist>
        <input name="value" required inputMode="decimal" placeholder="Valor (ex: 100 o 4:32)" className="h-11 rounded-xl border border-slate-300 px-3" />
        <select name="unit" className="h-11 rounded-xl border border-slate-300 px-3 bg-white">
          <option value="kg">kg</option>
          <option value="temps">temps (mm:ss)</option>
          <option value="reps">reps / rondes</option>
        </select>
        <input type="date" name="day" defaultValue={madridDate()} className="h-11 rounded-xl border border-slate-300 px-3" />
        <button className="h-11 rounded-xl bg-r5red text-white font-semibold">Afegir</button>
      </form>

      {list.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 text-center text-muted">Apunta la teva primera marca: un 1RM o un benchmark com el Fran.</div>
      ) : list.map((g) => (
        <details key={g.exercise + g.unit} className="bg-white rounded-2xl p-4">
          <summary className="flex items-center gap-3 cursor-pointer list-none">
            <div className="flex-1">
              <div className="font-semibold">{g.exercise}</div>
              <div className="text-xs text-muted">Millor marca · {new Date(g.best.day + "T12:00:00Z").toLocaleDateString("ca-ES")}</div>
            </div>
            <div className="font-display font-extrabold text-2xl">{fmtVal(g.best)}</div>
          </summary>
          {g.unit === "kg" && (
            <div className="mt-3">
              <div className="text-xs font-semibold text-muted mb-1">Percentatges del teu màxim</div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1 text-center">
                {[50, 60, 65, 70, 75, 80, 85, 90].map((pc) => (
                  <div key={pc} className="bg-slate-50 rounded-lg py-1">
                    <div className="text-[10px] text-muted">{pc}%</div>
                    <div className="text-sm font-semibold">{Math.round((g.best.value * pc) / 100 / 2.5) * 2.5}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <ul className="mt-3 text-sm">
            {g.history.map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-1 border-t border-slate-100">
                <span className="text-muted w-24">{new Date(p.day + "T12:00:00Z").toLocaleDateString("ca-ES")}</span>
                <span className="flex-1 font-semibold">{fmtVal(p)}</span>
                <form action={deletePrAction}><input type="hidden" name="id" value={p.id} /><button className="text-muted px-2" aria-label="Esborrar">✕</button></form>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

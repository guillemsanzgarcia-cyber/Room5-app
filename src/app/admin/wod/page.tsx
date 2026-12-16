import { saveWodAction } from "@/app/actions";
import { getClassTypes, getWods } from "@/lib/repo";
import { madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminWod({ searchParams }: { searchParams: Promise<{ day?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const day = sp.day ?? madridDate();
  const [types, wods] = await Promise.all([getClassTypes(), getWods(day)]);
  const guided = types.filter((t) => t.kind === "dirigida");

  return (
    <>
      <h1 className="font-display font-extrabold text-4xl uppercase">Carregar WOD</h1>
      {sp.ok && <div className="bg-emerald-50 text-emerald-800 rounded-xl p-3 text-sm">WOD publicat ✔</div>}
      {sp.error && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm">{sp.error}</div>}
      <form action={saveWodAction} className="bg-white rounded-2xl p-5 flex flex-col gap-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm font-semibold">Dia
            <input type="date" name="day" defaultValue={day} required className="mt-1 w-full h-11 rounded-xl border border-slate-300 px-3" />
          </label>
          <label className="text-sm font-semibold">Classe
            <select name="class_type_id" required className="mt-1 w-full h-11 rounded-xl border border-slate-300 px-3 bg-white">
              {guided.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        </div>
        <label className="text-sm font-semibold">Títol
          <input name="title" required placeholder="Ex: 6 rounds for time" className="mt-1 w-full h-11 rounded-xl border border-slate-300 px-3" />
        </label>
        <label className="text-sm font-semibold">Entrenament
          <textarea name="body" required rows={8} placeholder={"21-15-9\nThrusters 40/30 kg\nPull-ups"} className="mt-1 w-full rounded-xl border border-slate-300 p-3 font-mono text-sm" />
        </label>
        <button className="h-12 rounded-xl bg-r5red text-white font-semibold">Publicar WOD</button>
        <p className="text-xs text-muted">Si ja hi ha un WOD per aquest dia i classe, es substitueix.</p>
      </form>
      {wods.length > 0 && (
        <section>
          <h2 className="font-semibold text-muted mb-2">Ja publicats aquest dia</h2>
          <ul className="flex flex-col gap-2">
            {wods.map((w) => (
              <li key={w.id} className="bg-white rounded-xl p-3 text-sm"><b>{types.find((t) => t.id === w.class_type_id)?.name}</b> · {w.title}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

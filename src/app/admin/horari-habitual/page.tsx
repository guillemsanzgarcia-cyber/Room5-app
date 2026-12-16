import Link from "next/link";
import { addTemplateAction, deleteTemplateAction } from "@/app/actions";
import { SPACES } from "@/components/SessionForm";
import { getClassTypes, getTemplate } from "@/lib/repo";

export const dynamic = "force-dynamic";

const DAYS = ["Dilluns", "Dimarts", "Dimecres", "Dijous", "Divendres", "Dissabte", "Diumenge"];
const input = "h-10 rounded-xl border border-slate-300 px-2 bg-white text-sm";

export default async function HorariHabitual({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const [rows, types] = await Promise.all([getTemplate(), getClassTypes()]);
  const name = (id: string) => types.find((t) => t.id === id);

  return (
    <>
      <h1 className="font-display font-extrabold text-4xl uppercase">Horari habitual</h1>
      <p className="text-sm text-muted -mt-2">
        És la plantilla de cada setmana. Els canvis s&apos;apliquen a les setmanes que obris a partir d&apos;ara.
        Per canviar només un dia concret, fes-ho a <Link href="/admin/classes" className="underline">Horari</Link>.
      </p>
      {sp.error && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm">{sp.error}</div>}

      <form action={addTemplateAction} className="bg-white rounded-2xl p-4 flex flex-wrap gap-2 items-end">
        <select name="weekday" className={input}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select>
        <input type="time" name="start" required defaultValue="10:00" className={input} />
        <input type="time" name="end" required defaultValue="11:00" className={input} />
        <select name="class_type_id" className={input}>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <select name="space" className={input}>{SPACES.map((s) => <option key={s}>{s}</option>)}</select>
        <input type="number" name="capacity" min={1} defaultValue={12} className={`${input} w-16`} />
        <button className="h-10 px-4 rounded-xl bg-r5red text-white text-sm font-semibold">Afegir</button>
      </form>

      {DAYS.map((d, i) => {
        const list = rows.filter((r) => r.weekday === i + 1);
        if (!list.length) return null;
        return (
          <section key={d} id={`dia-${i + 1}`} className="bg-white rounded-2xl p-4">
            <h2 className="font-semibold mb-2">{d}</h2>
            {list.map((r) => {
              const t = name(r.class_type_id);
              return (
                <form key={r.id} action={deleteTemplateAction} className="flex items-center gap-2 text-sm py-1 border-b border-slate-100 last:border-0">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="weekday" value={r.weekday} />
                  <span className="w-2 h-2 rounded-full" style={{ background: t?.color }} />
                  <span className="w-24 font-semibold">{r.start_time}–{r.end_time}</span>
                  <span className="flex-1">{t?.name} <span className="text-muted">· {r.space} · {r.capacity} pl.</span></span>
                  <button className="text-muted hover:text-r5red px-2" aria-label="Treure">✕</button>
                </form>
              );
            })}
          </section>
        );
      })}
    </>
  );
}

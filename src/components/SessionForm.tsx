import type { ClassType } from "@/lib/types";

export const SPACES = ["Principal", "Pista A", "Pista B", "Open Box"];
const input = "mt-1 w-full h-11 rounded-xl border border-slate-300 px-3 bg-white";

type Defaults = { day: string; start: string; end: string; class_type_id: string; title: string; space: string; capacity: number };

/** Camps d'una classe (servei per afegir i per editar) */
export function SessionFields({ types, d }: { types: ClassType[]; d: Defaults }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm font-semibold col-span-3 sm:col-span-1">Dia
          <input type="date" name="day" defaultValue={d.day} required className={input} />
        </label>
        <label className="text-sm font-semibold">Inici
          <input type="time" name="start" defaultValue={d.start} step={300} required className={input} />
        </label>
        <label className="text-sm font-semibold">Final
          <input type="time" name="end" defaultValue={d.end} step={300} required className={input} />
        </label>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="text-sm font-semibold">Tipus
          <select name="class_type_id" defaultValue={d.class_type_id} className={input}>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Espai
          <select name="space" defaultValue={d.space} className={input}>
            {SPACES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Places
          <input type="number" name="capacity" min={1} max={60} defaultValue={d.capacity} required className={input} />
        </label>
      </div>
      <label className="text-sm font-semibold">Nom especial <span className="font-normal text-muted">(opcional, p. ex. &quot;Room5 Hybrid Race&quot;)</span>
        <input name="title" defaultValue={d.title} placeholder="Si el deixes buit, surt el nom del tipus" className={input} />
      </label>
    </>
  );
}

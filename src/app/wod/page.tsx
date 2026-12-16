import { saveResultAction, toggleBumpAction } from "@/app/actions";
import { DayStrip } from "@/components/DayStrip";
import { WodCard } from "@/components/WodCard";
import { getBoard, getClassTypes, getMe, getWods } from "@/lib/repo";
import { dayLabel, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function WodPage({ searchParams }: { searchParams: Promise<{ day?: string; error?: string }> }) {
  const sp = await searchParams;
  const day = sp.day ?? madridDate();
  const [wods, types, me] = await Promise.all([getWods(day), getClassTypes(), getMe()]);
  const boards = await Promise.all(wods.map((w) => getBoard(w.id)));
  const canLog = day <= madridDate();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-extrabold text-4xl uppercase">WOD</h1>
      <DayStrip selected={day} base="/wod" days={7} back={6} />
      <h2 className="font-semibold first-letter:uppercase text-muted">{dayLabel(day)}</h2>
      {sp.error && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm">{sp.error}</div>}
      {wods.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 text-center text-muted">Encara no hi ha WOD publicat per aquest dia.</div>
      ) : (
        wods.map((w, i) => {
          const t = types.find((x) => x.id === w.class_type_id);
          const board = boards[i];
          const mine = board.find((r) => r.user_id === me?.id);
          return (
            <div key={w.id} id={`wod-${w.id}`} className="flex flex-col gap-2">
              <WodCard w={w} name={t?.name ?? ""} color={t?.color ?? "#000"} />
              <section className="bg-white rounded-2xl p-4">
                <h3 className="font-display font-bold text-xl uppercase">Pissarra</h3>
                {board.length === 0 ? (
                  <p className="text-sm text-muted mt-1">Encara no hi ha resultats. Sigues el primer!</p>
                ) : (
                  <ol className="mt-2 flex flex-col">
                    {board.map((r) => (
                      <li key={r.id} className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0">
                        <div className="w-8 h-8 rounded-full bg-navy text-white grid place-items-center text-xs font-bold shrink-0">
                          {r.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold truncate">{r.name}</div>
                          {r.note && <div className="text-xs text-muted truncate">{r.note}</div>}
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${r.rx ? "bg-r5red text-white" : "bg-slate-200 text-navy"}`}>{r.rx ? "RX" : "ESC"}</span>
                        <span className="font-display font-bold text-xl w-20 text-right">{r.score}</span>
                        <form action={toggleBumpAction.bind(null, r.id)}>
                          <button title="Cop de puny" className={`h-9 px-2 rounded-xl text-sm ${r.bumped ? "bg-amber-100" : "bg-slate-50"}`}>👊 {r.bumps || ""}</button>
                        </form>
                      </li>
                    ))}
                  </ol>
                )}
                {canLog && (
                  <details className="mt-3" open={!mine}>
                    <summary className="cursor-pointer text-sm font-semibold text-r5blue">{mine ? "Canviar el meu resultat" : "Apuntar el meu resultat"}</summary>
                    <form action={saveResultAction} className="mt-2 grid grid-cols-[1fr_auto] gap-2">
                      <input type="hidden" name="wod_id" value={w.id} />
                      <input type="hidden" name="day" value={day} />
                      <input name="score" required defaultValue={mine?.score} placeholder="Temps, rondes o kg (ex: 7:32)" className="h-11 rounded-xl border border-slate-300 px-3" />
                      <label className="h-11 px-3 rounded-xl border border-slate-300 flex items-center gap-2 text-sm font-semibold">
                        <input type="checkbox" name="rx" defaultChecked={mine ? mine.rx : true} className="accent-r5red" /> RX
                      </label>
                      <input name="note" defaultValue={mine?.note ?? ""} placeholder="Nota (opcional): pes, escalat..." className="h-11 rounded-xl border border-slate-300 px-3 col-span-2" />
                      <button className="h-11 rounded-xl bg-r5red text-white font-semibold col-span-2">Desar</button>
                    </form>
                  </details>
                )}
              </section>
            </div>
          );
        })
      )}
    </div>
  );
}

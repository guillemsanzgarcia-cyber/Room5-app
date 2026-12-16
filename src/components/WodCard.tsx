import type { Wod } from "@/lib/types";

export function WodCard({ w, name, color }: { w: Wod; name: string; color: string }) {
  return (
    <article className="bg-white rounded-2xl p-5">
      <div className="text-xs font-bold uppercase tracking-wide" style={{ color }}>{name}</div>
      <h3 className="font-display font-bold text-2xl uppercase mt-1">{w.title}</h3>
      <pre className="font-sans whitespace-pre-wrap text-[15px] leading-relaxed mt-2 text-slate-700">{w.body}</pre>
    </article>
  );
}

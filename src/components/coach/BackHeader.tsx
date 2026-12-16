import Link from "next/link";

export function BackHeader({ title, sub, back = "/entrenador" }: { title: string; sub?: string; back?: string }) {
  return (
    <div className="flex items-center gap-3">
      <Link href={back} aria-label="Enrere" className="w-11 h-11 shrink-0 rounded-full bg-white grid place-items-center text-xl">‹</Link>
      <div className="min-w-0">
        <h1 className="font-display font-extrabold text-3xl uppercase leading-none truncate">{title}</h1>
        {sub && <div className="text-sm text-muted first-letter:uppercase truncate">{sub}</div>}
      </div>
    </div>
  );
}

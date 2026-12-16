import Link from "next/link";
import { addDays, madridDate } from "@/lib/time";

/** Fila de dies (avui + 13) per triar dia */
export function DayStrip({ selected, base, days = 14, back = 0, extra = "" }: { selected: string; base: string; days?: number; back?: number; extra?: string }) {
  const today = madridDate();
  const list = Array.from({ length: days + back }, (_, i) => addDays(today, i - back)).filter((d) => new Date(d + "T12:00:00Z").getUTCDay() !== 0);
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
      {list.map((d) => {
        const dt = new Date(d + "T12:00:00Z");
        const on = d === selected;
        return (
          <Link key={d} href={`${base}?day=${d}${extra}`}
            className={`shrink-0 w-14 py-2 rounded-2xl text-center ${on ? "bg-navy text-white" : "bg-white text-navy"}`}>
            <div className={`text-xs uppercase ${on ? "text-soft" : "text-muted"}`}>
              {new Intl.DateTimeFormat("ca-ES", { timeZone: "UTC", weekday: "short" }).format(dt).replace(".", "")}
            </div>
            <div className="font-display font-bold text-2xl leading-tight">{dt.getUTCDate()}</div>
          </Link>
        );
      })}
    </div>
  );
}

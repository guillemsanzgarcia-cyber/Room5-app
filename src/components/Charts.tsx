// Gràfics senzills en HTML (sense llibreries): barres, barres horitzontals i mapa de calor.
// Un sol color per gràfic (blau del club); el valor exacte surt en passar el dit o el ratolí.

type Bar = { label: string; value: number; display: string; sub?: string; highlight?: boolean };

export function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-2 -translate-y-full z-10 hidden group-hover:block group-focus:block whitespace-nowrap rounded-lg bg-navy text-white text-xs font-semibold px-2 py-1 shadow-lg">
      {children}
    </span>
  );
}

/** Barres verticals; etiqueta de valor només a la darrera (la resta, en passar-hi per sobre) */
export function Bars({ data, height = 140, unit }: { data: Bar[]; height?: number; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div>
      <div className="relative flex items-end gap-1.5 border-b border-slate-200" style={{ height }}>
        {[0.5, 1].map((g) => <div key={g} className="absolute inset-x-0 border-t border-dashed border-slate-100" style={{ bottom: `${g * 100}%` }} />)}
        {data.map((d, i) => (
          <div key={i} tabIndex={0} className="group relative flex-1 h-full flex flex-col justify-end items-center outline-none" aria-label={`${d.label}: ${d.display}`}>
            {i === data.length - 1 && <span className="text-[11px] font-bold mb-1 whitespace-nowrap">{d.display}</span>}
            <div className={`w-full max-w-10 rounded-t-[4px] transition-opacity group-hover:opacity-80 ${d.highlight === false ? "bg-[#9DBBE3]" : "bg-r5blue"}`}
              style={{ height: `${Math.max(d.value > 0 ? 2 : 0, (d.value / max) * (height - 22))}px` }} />
            <Tip>{d.label}: {d.display}{d.sub && ` · ${d.sub}`}</Tip>
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 mt-1">
        {data.map((d, i) => <div key={i} className="flex-1 text-center text-[10px] text-muted truncate">{d.label}</div>)}
      </div>
      {unit && <div className="text-[10px] text-muted mt-1">{unit}</div>}
    </div>
  );
}

/** Barres horitzontals amb el valor al costat */
export function HBars({ data, color }: { data: (Bar & { color?: string })[]; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (data.length === 0) return <p className="text-sm text-muted">Encara no hi ha dades.</p>;
  return (
    <ul className="flex flex-col gap-2.5">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[8rem_1fr_auto] sm:grid-cols-[10rem_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate flex items-center gap-2">
            {d.color && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: d.color }} />}{d.label}
          </span>
          <span className="h-3 rounded-full bg-bg overflow-hidden">
            <span className="block h-full rounded-full" style={{ width: `${(d.value / max) * 100}%`, background: color ?? "#1F5FAF" }} />
          </span>
          <span className="font-semibold tabular-nums text-right">{d.display}{d.sub && <span className="block text-[10px] text-muted font-normal">{d.sub}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

const DAYS = ["Dl", "Dt", "Dc", "Dj", "Dv", "Ds"];
function heatColor(p: number) {
  // seqüencial d'un sol to: blau molt clar → blau del club
  const t = Math.min(1, Math.max(0, p / 100));
  const a = [232, 240, 251], b = [31, 95, 175];
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
  return `rgb(${c.join(",")})`;
}

/** Mapa de calor: ocupació mitjana per dia de la setmana i hora */
export function Heat({ cells }: { cells: { weekday: number; hour: number; pct: number; n: number }[] }) {
  const hours = [...new Set(cells.map((c) => c.hour))].sort((a, b) => a - b);
  if (hours.length === 0) return <p className="text-sm text-muted">Encara no hi ha prou classes fetes.</p>;
  const get = (d: number, h: number) => cells.find((c) => c.weekday === d && c.hour === h);
  return (
    <div className="overflow-x-auto no-scrollbar">
      <table className="w-full border-separate" style={{ borderSpacing: 3 }}>
        <thead>
          <tr><th /> {DAYS.map((d) => <th key={d} className="text-[11px] text-muted font-semibold">{d}</th>)}</tr>
        </thead>
        <tbody>
          {hours.map((h) => (
            <tr key={h}>
              <td className="text-[11px] text-muted pr-1 text-right tabular-nums">{String(h).padStart(2, "0")}h</td>
              {DAYS.map((_, i) => {
                const c = get(i + 1, h);
                return (
                  <td key={i} className="p-0">
                    {c ? (
                      <div tabIndex={0} className="group relative h-8 min-w-9 rounded-md grid place-items-center text-[11px] font-semibold outline-none"
                        style={{ background: heatColor(c.pct), color: c.pct > 55 ? "#fff" : "#0d1b2e" }}>
                        {c.pct}%
                        <Tip>{DAYS[i]} {h}h · {c.pct}% ple · {c.n} classes</Tip>
                      </div>
                    ) : <div className="h-8 min-w-9 rounded-md bg-slate-50" />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-2 mt-2 text-[11px] text-muted">
        <span>Buit</span>
        <span className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${heatColor(0)}, ${heatColor(100)})` }} />
        <span>Ple</span>
      </div>
    </div>
  );
}

/** Una barra dividida (assistència): estat amb etiqueta, no només color */
export function Split({ parts }: { parts: { label: string; value: number; color: string; icon: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (!total) return <p className="text-sm text-muted">Encara no s&apos;ha passat llista.</p>;
  return (
    <div>
      <div className="flex h-4 rounded-full overflow-hidden gap-[2px] bg-white">
        {parts.filter((p) => p.value > 0).map((p) => <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${p.value}`} />)}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: p.color }} />{p.icon} {p.label} <b className="tabular-nums">{p.value}</b>
            <span className="text-muted">({Math.round((p.value / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

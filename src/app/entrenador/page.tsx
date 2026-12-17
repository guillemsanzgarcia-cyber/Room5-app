import Link from "next/link";
import { DayStrip } from "@/components/DayStrip";
import { Countdown } from "@/components/Countdown";
import { ClockButton } from "@/components/coach/ClockButton";
import { getClocks, getInvites, getMe, getSessions } from "@/lib/repo";
import { addDays, dayLabel, hhmm, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

const TOOLS = [
  { href: "/entrenador/socis", label: "Socis", sub: "Buscar, tarifa, baixes", icon: "M16 11a4 4 0 1 0-8 0M3 21c0-3.5 4-5.5 9-5.5s9 2 9 5.5", tone: "bg-[#E8F0FB] text-r5blue" },
  { href: "/entrenador/alta", label: "Nova alta", sub: "Preparar un soci nou", icon: "M12 5v14M5 12h14", tone: "bg-[#FCE9EA] text-r5red" },
  { href: "/admin/classes", label: "Horari", sub: "Moure i anul·lar classes", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", tone: "bg-[#FFF6D6] text-[#9A7A00]" },
  { href: "/admin/wod", label: "WOD", sub: "Carregar l'entreno", icon: "M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12", tone: "bg-[#EAF6E3] text-[#3F7F1F]" },
  { href: "/admin/caixa", label: "Caixa", sub: "Quotes i cobraments", icon: "M3 7h18v12H3zM3 11h18M7 15h3", tone: "bg-[#E6F6EF] text-[#137A4B]" },
  { href: "/entrenador/fitxar", label: "Fitxatges", sub: "Hores del staff", icon: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", tone: "bg-[#F1ECFA] text-[#6B44A8]" },
  { href: "/admin", label: "Admin", sub: "Tot el control", icon: "M4 21V10M10 21V4M16 21v-7M22 21H2", tone: "bg-[#E7EAF0] text-navy" },
];

function Ico({ d }: { d: string }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

export default async function CoachHome({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const today = madridDate();
  const asked = (await searchParams).day;
  const now = Date.now();
  let day = asked ?? today;
  const [me, first0, clocks, invites] = await Promise.all([getMe(), getSessions(day), getClocks(), getInvites()]);
  let sessions = first0;
  // Si avui ja s'han acabat totes les classes, ensenyem el següent dia amb classes
  if (!asked) {
    for (let i = 0; i < 3 && !sessions.some((s) => s.kind === "dirigida" && !s.cancelled && new Date(s.ends_at).getTime() > now); i++) {
      day = addDays(day, 1);
      sessions = await getSessions(day);
    }
  }
  const classes = sessions.filter((s) => s.kind === "dirigida" && !s.cancelled);
  const open = sessions.filter((s) => s.kind === "lliure" && !s.cancelled);
  const openBooked = open.reduce((a, s) => a + s.booked, 0);
  const live = day === today || !asked
    ? classes.find((s) => new Date(s.starts_at).getTime() <= now && new Date(s.ends_at).getTime() > now)
      ?? classes.find((s) => new Date(s.starts_at).getTime() > now)
    : undefined;
  const isLive = live && new Date(live.starts_at).getTime() <= now;
  const first = me?.full_name.split(" ")[0] ?? "";

  return (
    <>
      {/* Capçalera */}
      <section className="relative overflow-hidden rounded-3xl bg-navy text-white p-5 flex flex-col gap-4">
        <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-r5red/25 blur-2xl" aria-hidden="true" />
        <div className="relative">
          <div className="text-xs font-bold uppercase tracking-widest text-soft">Entrenador</div>
          <div className="font-display font-extrabold text-4xl uppercase leading-tight">Hola, {first} 👋</div>
          <div className="text-sm text-soft first-letter:uppercase">{dayLabel(today)}</div>
        </div>
        <div className="relative"><ClockButton openSince={clocks.mine?.in_at ?? null} /></div>
      </section>

      {/* Classe d'ara */}
      {live && (
        <Link href={`/entrenador/classe/${live.id}`} className="rounded-3xl p-5 text-white flex flex-col gap-1 shadow-lg active:scale-[.99] transition-transform"
          style={{ background: `linear-gradient(135deg, ${live.color}, #0d1b2e)` }}>
          <div className="text-xs font-bold uppercase tracking-widest opacity-90 flex items-center gap-2">
            {isLive ? <><span className="w-2 h-2 rounded-full bg-white animate-pulse" /> Ara mateix</> : "Propera classe"}
          </div>
          <div className="font-display font-extrabold text-3xl uppercase leading-tight">{live.title ?? live.class_name}</div>
          <div className="text-sm opacity-90">{hhmm(live.starts_at)}–{hhmm(live.ends_at)} · {live.space} · {live.booked}/{live.capacity} apuntats</div>
          {!isLive && <div className="text-sm opacity-90"><Countdown to={live.starts_at} /></div>}
          <div className="mt-3 h-12 rounded-2xl bg-white text-navy font-bold grid place-items-center">Passar llista →</div>
        </Link>
      )}

      {/* Eines */}
      <section className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {TOOLS.map((t) => (
          <Link key={t.href} href={t.href} className="bg-white rounded-2xl p-4 flex flex-col gap-3 active:scale-[.98] transition-transform">
            <span className={`w-11 h-11 rounded-xl grid place-items-center ${t.tone}`}><Ico d={t.icon} /></span>
            <span>
              <span className="block font-bold">{t.label}
                {t.href === "/entrenador/alta" && invites.length > 0 && <span className="ml-1.5 text-xs bg-r5red text-white rounded-full px-1.5 align-middle">{invites.length}</span>}
              </span>
              <span className="block text-xs text-muted">{t.sub}</span>
            </span>
          </Link>
        ))}
      </section>

      {/* Classes del dia */}
      <section className="flex flex-col gap-3">
        <h2 className="font-display font-bold text-2xl uppercase">Classes{day !== today && <span className="text-muted text-base normal-case font-sans font-semibold ml-2">{dayLabel(day, { weekday: "long", day: "numeric" })}</span>}</h2>
        <DayStrip selected={day} base="/entrenador" back={1} days={7} />
        {classes.length === 0 ? (
          <p className="bg-white rounded-2xl p-6 text-center text-muted">No hi ha classes dirigides aquest dia.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {classes.map((s) => {
              const past = new Date(s.ends_at).getTime() < now;
              const pct = Math.min(100, Math.round((s.booked / s.capacity) * 100));
              return (
                <li key={s.id}>
                  <Link href={`/entrenador/classe/${s.id}`} className={`bg-white rounded-2xl p-3 flex items-center gap-3 active:scale-[.99] transition-transform ${past ? "opacity-60" : ""} ${live?.id === s.id ? "ring-2 ring-r5red" : ""}`}>
                    <span className="w-1.5 self-stretch rounded-full" style={{ background: s.color }} />
                    <span className="font-display font-bold text-2xl w-16">{hhmm(s.starts_at)}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold truncate">{s.title ?? s.class_name}</span>
                      <span className="block text-xs text-muted">{s.space}</span>
                      <span className="mt-1.5 block h-1.5 rounded-full bg-bg overflow-hidden">
                        <span className={`block h-full rounded-full ${pct >= 100 ? "bg-r5red" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
                      </span>
                    </span>
                    <span className="text-sm font-bold w-12 text-right">{s.booked}/{s.capacity}</span>
                    <span className="text-muted">›</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {open.length > 0 && (
          <div className="bg-white rounded-2xl p-4 flex items-center gap-3">
            <span className="w-11 h-11 rounded-xl grid place-items-center bg-[#EEF0F3] text-[#5A6475] font-display font-extrabold">OB</span>
            <span className="flex-1">
              <span className="block font-semibold">Open Box</span>
              <span className="block text-xs text-muted">{openBooked} reserves en {open.length} franges de 30 min</span>
            </span>
          </div>
        )}
      </section>
    </>
  );
}

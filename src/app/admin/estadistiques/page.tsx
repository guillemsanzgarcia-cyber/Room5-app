import { Bars, HBars, Heat, Split } from "@/components/Charts";
import { getAdminStats } from "@/lib/repo";
import { euros } from "@/lib/time";

export const dynamic = "force-dynamic";

const CONCEPT: Record<string, string> = { quota: "Quotes", sessio_solta: "Sessions soltes", personal: "Entrenament personal", botiga: "Botiga", altres: "Altres" };
const METHOD: Record<string, string> = { efectiu: "💶 Efectiu", bizum: "📱 Bizum", targeta: "💳 Targeta", domiciliacio: "🏦 Domiciliació", transferencia: "🔁 Transferència" };
const monthName = (p: string) => new Intl.DateTimeFormat("ca-ES", { timeZone: "UTC", month: "short" }).format(new Date(p + "T12:00:00Z")).replace(".", "");
const weekName = (m: string) => new Intl.DateTimeFormat("ca-ES", { timeZone: "UTC", day: "numeric", month: "numeric" }).format(new Date(m + "T12:00:00Z"));

function Card({ title, sub, children, className = "" }: { title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-white rounded-2xl p-4 md:p-5 flex flex-col gap-3 ${className}`}>
      <div>
        <h2 className="font-display font-bold text-xl uppercase leading-tight">{title}</h2>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

export default async function Estadistiques() {
  const st = await getAdminStats();
  const thisMonth = st.incomeByMonth.at(-1)?.cents ?? 0;
  const prevMonth = st.incomeByMonth.at(-2)?.cents ?? 0;
  const last = [...st.weeks].reverse().find((w) => w.capacity > 0) ?? st.weeks.at(-1)!; // setmana més recent amb classes
  const occ = last.capacity ? Math.round((last.booked / last.capacity) * 100) : 0;
  const att = st.attendance;
  const showRate = att.present + att.absent ? Math.round((att.present / (att.present + att.absent)) * 100) : null;
  const kpi = "bg-white rounded-2xl p-4";
  return (
    <>
      <h1 className="font-display font-extrabold text-4xl uppercase">Estadístiques</h1>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-navy text-white rounded-2xl p-4">
          <div className="text-soft text-xs">Ingressos aquest mes</div>
          <div className="font-display font-extrabold text-3xl">{euros(thisMonth)}</div>
          {prevMonth > 0 && <div className="text-xs text-soft">Mes passat: {euros(prevMonth)}</div>}
        </div>
        <div className="bg-navy text-white rounded-2xl p-4">
          <div className="text-soft text-xs">Quotes previstes / mes</div>
          <div className="font-display font-extrabold text-3xl">{euros(st.mrrCents)}</div>
          <div className="text-xs text-soft">{st.activeMembers} socis actius</div>
        </div>
        <div className={kpi}>
          <div className="text-muted text-xs">Ocupació classes (última setmana)</div>
          <div className="font-display font-extrabold text-3xl">{occ}%</div>
          <div className="text-xs text-muted">{last.booked} de {last.capacity} places</div>
        </div>
        <div className={kpi}>
          <div className="text-muted text-xs">Assistència (30 dies)</div>
          <div className="font-display font-extrabold text-3xl">{showRate == null ? "—" : `${showRate}%`}</div>
          <div className="text-xs text-muted">dels que s&apos;han marcat</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 [&>*]:min-w-0">
        <Card title="Ingressos per mes" sub="Tot el que s'ha cobrat (quotes, sessions, botiga...)">
          <Bars data={st.incomeByMonth.map((m, i) => ({ label: monthName(m.period), value: m.cents, display: euros(m.cents), highlight: i === st.incomeByMonth.length - 1 ? true : undefined }))} />
        </Card>
        <Card title="Reserves per setmana" sub="Classes dirigides · la barra clara és la setmana en curs">
          <Bars data={st.weeks.map((w, i) => ({ label: weekName(w.monday), value: w.booked, display: `${w.booked} reserves`, sub: w.capacity ? `${Math.round((w.booked / w.capacity) * 100)}% ple` : undefined, highlight: i === st.weeks.length - 1 ? false : undefined }))} />
        </Card>
        <Card title="Quan s'omple el box" sub="Ocupació mitjana de les classes dirigides, últimes 4 setmanes" className="lg:col-span-2">
          <Heat cells={st.heat} />
        </Card>
        <Card title="Ocupació per tipus de classe" sub="Últimes 8 setmanes">
          <HBars data={st.byType.map((t) => ({ label: t.name, value: t.pct, display: `${t.pct}%`, sub: `${t.sessions} classes`, color: t.color }))} />
        </Card>
        <Card title="Socis per tarifa" sub="Socis actius i el que suma cada tarifa al mes">
          <HBars data={st.plans.map((p) => ({ label: p.name, value: p.members, display: `${p.members}`, sub: euros(p.cents) }))} />
        </Card>
        <Card title="D'on ve el diner" sub="Aquest mes, per concepte">
          <HBars data={st.incomeByConcept.map((c) => ({ label: CONCEPT[c.concept] ?? c.concept, value: c.cents, display: euros(c.cents) }))} />
        </Card>
        <Card title="Com paguen" sub="Aquest mes, per forma de pagament">
          <HBars data={st.incomeByMethod.map((c) => ({ label: METHOD[c.method] ?? c.method, value: c.cents, display: euros(c.cents) }))} />
        </Card>
        <Card title="Open Box per setmana" sub="Franges de 30 min reservades">
          <Bars height={110} data={st.openWeeks.map((w, i) => ({ label: weekName(w.monday), value: w.booked, display: `${w.booked} franges`, highlight: i === st.openWeeks.length - 1 ? false : undefined }))} />
        </Card>
        <Card title="Passar llista" sub="Últims 30 dies">
          <Split parts={[
            { label: "Han vingut", value: att.present, color: "#1F9D55", icon: "✔" },
            { label: "No han vingut", value: att.absent, color: "#D42A33", icon: "✕" },
            { label: "Sense marcar", value: att.unmarked, color: "#C5CCD6", icon: "–" },
          ]} />
        </Card>
      </div>
    </>
  );
}

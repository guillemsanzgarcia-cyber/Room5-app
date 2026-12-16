import Link from "next/link";
import { redirect } from "next/navigation";
import { Constancy } from "@/components/Constancy";
import { Countdown } from "@/components/Countdown";
import { Meters } from "@/components/Meters";
import { Notices } from "@/components/Notices";
import { Upgrade } from "@/components/Upgrade";
import { SessionCard } from "@/components/SessionCard";
import { WodCard } from "@/components/WodCard";
import { getClassTypes, getMe, getMyUpcoming, getNextOpenClass, getNotices, getPlans, getStats, getWods } from "@/lib/repo";
import { madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await getMe();
  if (!me) redirect("/login");
  const [upcoming, wods, types, notices, stats, plans] = await Promise.all([getMyUpcoming(), getWods(madridDate()), getClassTypes(), getNotices(), getStats(me), getPlans()]);
  const next = upcoming[0];
  const suggestion = next ? null : await getNextOpenClass();
  const first = me.full_name.split(" ")[0];

  return (
    <div className="flex flex-col gap-6">
      <header>
        <div className="text-muted text-sm">Hola, {first} 👋</div>
        <h1 className="font-display font-extrabold text-4xl uppercase">A entrenar!</h1>
      </header>

      <Notices list={notices} />

      {next && (
        <Link href="/reserves" className="block rounded-3xl p-5 text-white" style={{ background: `linear-gradient(135deg, ${next.color}, #0D1B2E)` }}>
          <div className="text-xs uppercase tracking-wide opacity-80">La teva propera classe</div>
          <div className="font-display font-extrabold text-3xl uppercase mt-1">{next.class_name}</div>
          <div className="font-semibold mt-2"><Countdown to={next.starts_at} /></div>
          <div className="text-sm opacity-90 first-letter:uppercase">
            {new Intl.DateTimeFormat("ca-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(next.starts_at))} · {next.space}
          </div>
        </Link>
      )}

      {suggestion && (
        <section>
          <h2 className="font-display font-bold text-2xl uppercase mb-2">Propera classe amb places</h2>
          <SessionCard s={suggestion} showDay />
        </section>
      )}

      <Constancy st={stats} />

      <Meters me={me} />
      <Upgrade me={me} plans={plans} />

      <section>
        <div className="flex items-baseline justify-between mb-2">
          <h2 className="font-display font-bold text-2xl uppercase">Les meves reserves</h2>
          <Link href="/reserves" className="text-r5blue text-sm font-semibold">+ Reservar</Link>
        </div>
        {upcoming.length === 0 ? (
          <Link href="/reserves" className="block bg-white rounded-2xl p-5 text-center text-muted">
            No tens cap classe reservada. <span className="text-r5red font-semibold">{"Reserva'n una →"}</span>
          </Link>
        ) : (
          <div className="flex flex-col gap-3">{upcoming.slice(0, 3).map((s) => <SessionCard key={s.id} s={s} showDay />)}</div>
        )}
      </section>

      <section>
        <h2 className="font-display font-bold text-2xl uppercase mb-2">WOD d&apos;avui</h2>
        {wods.length === 0 ? (
          <div className="bg-white rounded-2xl p-5 text-muted">Encara no s&apos;ha publicat el WOD d&apos;avui.</div>
        ) : (
          <div className="flex flex-col gap-3">
            {wods.slice(0, 1).map((w) => {
              const t = types.find((x) => x.id === w.class_type_id);
              return <WodCard key={w.id} w={w} name={t?.name ?? ""} color={t?.color ?? "#000"} />;
            })}
            {wods.length > 1 && <Link href="/wod" className="text-r5blue text-sm font-semibold">Veure tots els WOD d&apos;avui →</Link>}
          </div>
        )}
      </section>
    </div>
  );
}

import Link from "next/link";
import { ADMIN_SECTIONS } from "@/lib/adminNav";
import { getActivity, getInvites, getPayments, getQuotas, getSessions } from "@/lib/repo";
import { dayLabel, euros, hhmm, madridDate, madridToDate } from "@/lib/time";

export const dynamic = "force-dynamic";

function wa(phone: string, name: string) {
  const n = phone.replace(/\D/g, "");
  const text = `Hola ${name.split(" ")[0]}! Fa dies que no et veiem pel box 😊 Tot bé? T'esperem a la propera classe 💪`;
  return `https://wa.me/${n.length === 9 ? "34" + n : n}?text=${encodeURIComponent(text)}`;
}

export default async function AdminHome() {
  const today = madridDate();
  const period = today.slice(0, 8) + "01";
  const [sessions, quotas, activity, invites, pays] = await Promise.all([
    getSessions(today), getQuotas(period), getActivity(), getInvites(),
    getPayments(madridToDate(today, "00:00"), madridToDate(today, "23:59")),
  ]);
  const now = Date.now();
  const classes = sessions.filter((s) => s.kind === "dirigida");
  const open = sessions.filter((s) => s.kind === "lliure");
  const booked = classes.reduce((a, s) => a + s.booked, 0);
  const cap = classes.reduce((a, s) => a + s.capacity, 0);
  const pending = quotas.filter((q) => !q.paid);
  const cashToday = pays.filter((p) => p.status === "pagat").reduce((a, p) => a + p.amount_cents, 0);
  const days = (iso: string | null) => (iso ? Math.floor((now - new Date(iso).getTime()) / 86400_000) : null);
  const cooling = activity.map((a) => ({ ...a, ago: days(a.last_visit) }))
    .filter((a) => a.ago == null || a.ago >= 10 || (a.prev30 >= 4 && a.last30 < a.prev30 / 2))
    .sort((a, b) => (b.ago ?? 999) - (a.ago ?? 999));
  const kpi = "bg-white rounded-2xl p-4 flex flex-col";

  return (
    <>
      <div>
        <h1 className="font-display font-extrabold text-4xl uppercase">Avui</h1>
        <p className="text-muted first-letter:uppercase">{dayLabel(today)}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-navy text-white rounded-2xl p-4">
          <div className="text-soft text-xs">Reserves a classes</div>
          <div className="font-display font-extrabold text-3xl">{booked}<span className="text-base text-soft">/{cap}</span></div>
          <div className="text-xs text-soft">{cap ? Math.round((booked / cap) * 100) : 0}% ple · Open Box {open.reduce((a, s) => a + s.booked, 0)}</div>
        </div>
        <Link href="/admin/caixa" className="bg-navy text-white rounded-2xl p-4">
          <div className="text-soft text-xs">Cobrat avui</div>
          <div className="font-display font-extrabold text-3xl">{euros(cashToday)}</div>
          <div className="text-xs text-soft">{pays.filter((p) => p.status === "pagat").length} cobraments →</div>
        </Link>
        <Link href="/admin/caixa" className={kpi}>
          <span className="text-muted text-xs">Quotes pendents</span>
          <span className="font-display font-extrabold text-3xl text-r5red">{pending.length}</span>
          <span className="text-xs text-muted">{euros(pending.reduce((a, q) => a + q.due_cents, 0))} per cobrar →</span>
        </Link>
        <Link href="/admin/socis/alta" className={kpi}>
          <span className="text-muted text-xs">Altes pendents d&apos;entrar</span>
          <span className="font-display font-extrabold text-3xl">{invites.length}</span>
          <span className="text-xs text-muted">Nova alta →</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-4 items-start [&>*]:min-w-0">
        <section className="bg-white rounded-2xl p-4 md:p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display font-bold text-xl uppercase">Classes d&apos;avui</h2>
            <Link href="/admin/classes" className="text-sm text-r5blue font-semibold">Horari →</Link>
          </div>
          {classes.length === 0 ? <p className="text-sm text-muted mt-2">Avui no hi ha classes dirigides.</p> : (
            <ul className="mt-2 divide-y divide-slate-100">
              {classes.map((s) => {
                const past = new Date(s.ends_at).getTime() < now;
                const live = !past && new Date(s.starts_at).getTime() <= now;
                const pct = Math.min(100, Math.round((s.booked / s.capacity) * 100));
                return (
                  <li key={s.id}>
                    <Link href={`/entrenador/classe/${s.id}`} className={`flex items-center gap-3 py-2.5 ${past ? "opacity-55" : ""}`}>
                      <span className="w-1.5 h-9 rounded-full" style={{ background: s.color }} />
                      <span className="font-display font-bold text-xl w-14">{hhmm(s.starts_at)}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold truncate">{s.class_name}{live && <span className="ml-2 text-[10px] uppercase font-bold text-r5red">ara</span>}</span>
                        <span className="block text-xs text-muted">{s.space}</span>
                      </span>
                      <span className="hidden sm:block w-24 h-2 rounded-full bg-bg overflow-hidden">
                        <span className={`block h-full ${pct >= 100 ? "bg-r5red" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
                      </span>
                      <span className="text-sm font-bold w-12 text-right tabular-nums">{s.booked}/{s.capacity}</span>
                      <span className="text-xs text-r5blue font-semibold w-16 text-right">Llista →</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-4">
          <section className="bg-white rounded-2xl p-4 md:p-5">
            <h2 className="font-display font-bold text-xl uppercase">Socis que s&apos;enfreden</h2>
            <p className="text-xs text-muted">10 dies o més sense venir, o venen menys de la meitat que el mes anterior.</p>
            {cooling.length === 0 ? <p className="text-sm text-muted mt-2">Cap. Tothom ve amb regularitat 👏</p> : (
              <ul className="mt-2 divide-y divide-slate-100">
                {cooling.slice(0, 8).map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2 text-sm">
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{a.full_name}</div>
                      <div className="text-xs text-muted">{a.ago == null ? "No ha vingut mai des de l'app" : `Fa ${a.ago} dies`} · {a.last30} entrenos en 30 dies</div>
                    </div>
                    {a.phone ? <a href={wa(a.phone, a.full_name)} target="_blank" rel="noreferrer" className="h-9 px-3 rounded-xl bg-[#25D366] text-white text-xs font-bold grid place-items-center">WhatsApp</a>
                      : <span className="text-xs text-muted">sense telèfon</span>}
                  </li>
                ))}
              </ul>
            )}
            {cooling.length > 8 && <p className="text-xs text-muted mt-2">I {cooling.length - 8} més.</p>}
          </section>

          <section className="grid grid-cols-2 gap-3">
            {ADMIN_SECTIONS.filter((s) => s.id !== "avui").map((s) => (
              <Link key={s.id} href={s.href} className="bg-white rounded-2xl p-3 flex items-center gap-3 active:scale-[.98] transition-transform">
                <span className={`w-10 h-10 shrink-0 rounded-xl grid place-items-center ${s.tone}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={s.icon} /></svg>
                </span>
                <span className="font-semibold text-sm">{s.label}</span>
              </Link>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}

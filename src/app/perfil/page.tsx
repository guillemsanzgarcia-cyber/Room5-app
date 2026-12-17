import { redirect } from "next/navigation";
import { Meters } from "@/components/Meters";
import Link from "next/link";
import { setPasswordAction, signOutAction, updateProfileAction } from "@/app/actions";
import { getMe, getMyPayments, getMyPhone, getPlans } from "@/lib/repo";
import { euros, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

const lim = (n: number | null) => (n == null ? "il·limitades" : String(n));

export default async function Perfil({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; pwok?: string; pwerror?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  const [plans, phone, pays] = await Promise.all([getPlans(), getMyPhone(), getMyPayments()]);
  const period = madridDate().slice(0, 8) + "01";
  const paidNow = pays.find((p) => p.concept === "quota" && p.period === period && p.status === "pagat");
  const owes = !!me.plan && me.plan.price_cents > 0 && !paidNow;
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-display font-extrabold text-4xl uppercase">{me.full_name}</h1>
        <div className="text-muted text-sm">{me.email}</div>
      </header>
      <Link href="/marques" className="bg-white rounded-2xl p-4 flex items-center justify-between font-semibold">
        <span>🏋️ Les meves marques i benchmarks</span><span className="text-r5blue">→</span>
      </Link>
      <Meters me={me} />
      <section>
        <h2 className="font-display font-bold text-2xl uppercase mb-2">Tarifes</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {plans.filter((p) => p.public !== false || me.plan?.id === p.id).map((p) => (
            <div key={p.id} className={`bg-white rounded-2xl p-4 border-2 ${me.plan?.id === p.id ? "border-r5red" : "border-transparent"}`}>
              <div className="flex justify-between items-baseline">
                <div className="font-display font-bold text-xl uppercase">{p.name}</div>
                <div className="font-bold">{euros(p.price_cents)}<span className="text-muted text-xs font-normal">/mes</span></div>
              </div>
              <div className="text-sm text-muted mt-1">{lim(p.guided_per_month)} dirigides · {lim(p.open_per_month)} open box</div>
              {me.plan?.id === p.id && <div className="text-xs font-semibold text-r5red mt-2">La teva tarifa</div>}
            </div>
          ))}
        </div>
        <p className="text-xs text-muted mt-3">Sessió solta 12 € · Entrenament personal 35 €. Per canviar de tarifa, parla amb l&apos;equip (aviat es podrà fer des d&apos;aquí).</p>
      </section>
      <section>
        <h2 className="font-display font-bold text-2xl uppercase mb-2">Les meves dades</h2>
        {sp.ok && <div className="bg-emerald-50 text-emerald-800 rounded-xl p-3 text-sm mb-2">Desat ✔</div>}
        {sp.error && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm mb-2">{sp.error}</div>}
        <form action={updateProfileAction} className="bg-white rounded-2xl p-4 grid sm:grid-cols-[1fr_1fr_auto] gap-2">
          <input name="full_name" defaultValue={me.full_name} required placeholder="Nom i cognoms" className="h-11 rounded-xl border border-slate-300 px-3" />
          <input name="phone" defaultValue={phone} inputMode="tel" placeholder="Telèfon (WhatsApp)" className="h-11 rounded-xl border border-slate-300 px-3" />
          <button className="h-11 px-4 rounded-xl bg-navy text-white font-semibold">Desar</button>
        </form>
      </section>
      <section>
        <h2 className="font-display font-bold text-2xl uppercase mb-2">Els meus pagaments</h2>
        {me.plan && me.plan.price_cents > 0 && (
          <div className={`rounded-2xl p-4 mb-2 flex items-center gap-3 ${owes ? "bg-amber-50" : "bg-emerald-50"}`}>
            <span className="text-2xl">{owes ? "⏳" : "✅"}</span>
            <div className="flex-1 text-sm">
              <div className="font-semibold">{owes ? "Quota d'aquest mes pendent" : "Quota d'aquest mes pagada"}</div>
              <div className="text-muted">{owes ? "Pots pagar-la al box en efectiu, Bizum o targeta." : `Gràcies! ${euros(paidNow!.amount_cents)}`}</div>
            </div>
          </div>
        )}
        {pays.length === 0 ? <p className="bg-white rounded-2xl p-4 text-sm text-muted">Encara no hi ha cap pagament.</p> : (
          <ul className="bg-white rounded-2xl divide-y divide-slate-100">
            {pays.slice(0, 12).map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="flex-1">
                  <span className="block font-semibold">
                    {p.concept === "quota" && p.period ? `Quota de ${new Intl.DateTimeFormat("ca-ES", { timeZone: "UTC", month: "long" }).format(new Date(p.period + "T12:00:00Z"))}`
                      : p.concept === "sessio_solta" ? `${p.qty} ${p.qty === 1 ? "sessió solta" : "sessions soltes"}` : p.concept === "personal" ? "Entrenament personal" : p.note ?? "Compra"}
                  </span>
                  <span className="block text-xs text-muted">{new Intl.DateTimeFormat("ca-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", year: "numeric" }).format(new Date(p.created_at))}</span>
                </span>
                <b>{euros(p.amount_cents)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section id="contrasenya">
        <h2 className="font-display font-bold text-2xl uppercase mb-2">Contrasenya</h2>
        {sp.pwok && <div className="bg-emerald-50 text-emerald-800 rounded-xl p-3 text-sm mb-2">Contrasenya desada ✔ Ja pots entrar amb «Tinc contrasenya».</div>}
        {sp.pwerror && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm mb-2">{sp.pwerror}</div>}
        <form action={setPasswordAction} className="bg-white rounded-2xl p-4 grid sm:grid-cols-[1fr_1fr_auto] gap-2">
          <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Nova contrasenya (mín. 8)" className="h-11 rounded-xl border border-slate-300 px-3" />
          <input name="password2" type="password" required minLength={8} autoComplete="new-password" placeholder="Repeteix-la" className="h-11 rounded-xl border border-slate-300 px-3" />
          <button className="h-11 px-4 rounded-xl bg-navy text-white font-semibold">Desar</button>
        </form>
        <p className="text-xs text-muted mt-2">Així podràs entrar amb el correu i la contrasenya, sense esperar l&apos;enllaç.</p>
      </section>
      <form action={signOutAction} className="md:hidden"><button className="text-sm text-muted underline">Tancar sessió</button></form>
    </div>
  );
}

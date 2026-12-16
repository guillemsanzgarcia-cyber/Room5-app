import { redirect } from "next/navigation";
import { Meters } from "@/components/Meters";
import { signOutAction } from "@/app/actions";
import { getMe, getPlans } from "@/lib/repo";
import { euros } from "@/lib/time";

export const dynamic = "force-dynamic";

const lim = (n: number | null) => (n == null ? "il·limitades" : String(n));

export default async function Perfil() {
  const me = await getMe();
  if (!me) redirect("/login");
  const plans = await getPlans();
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-display font-extrabold text-4xl uppercase">{me.full_name}</h1>
        <div className="text-muted text-sm">{me.email}</div>
      </header>
      <Meters me={me} />
      <section>
        <h2 className="font-display font-bold text-2xl uppercase mb-2">Tarifes</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {plans.map((p) => (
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
      <form action={signOutAction} className="md:hidden"><button className="text-sm text-muted underline">Tancar sessió</button></form>
    </div>
  );
}

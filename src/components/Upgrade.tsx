import Link from "next/link";
import { euros } from "@/lib/time";
import type { Me, Plan } from "@/lib/types";

/** Suggeriment suau de pujar de tarifa quan el soci ha esgotat les sessions del mes */
export function Upgrade({ me, plans }: { me: Me; plans: Plan[] }) {
  const p = me.plan;
  if (!p) return null;
  const guidedOut = p.guided_per_month != null && me.usedGuided >= p.guided_per_month;
  const openOut = p.open_per_month != null && me.usedOpen >= p.open_per_month;
  if (!guidedOut && !openOut) return null;
  const next = plans
    .filter((x) => x.id !== "casual-estudiant" && x.public !== false && x.price_cents > p.price_cents)
    .sort((a, b) => a.price_cents - b.price_cents)[0];
  if (!next) return null;
  const lim = (n: number | null) => (n == null ? "il·limitades" : n);
  return (
    <section className="rounded-2xl p-4 border-2 border-dashed border-r5blue bg-white">
      <div className="font-semibold">Has fet totes les sessions {guidedOut ? "dirigides" : "d'Open Box"} d&apos;aquest mes 👏</div>
      <p className="text-sm text-muted mt-1">
        Amb <b>{next.name}</b> tindries {lim(next.guided_per_month)} dirigides i {lim(next.open_per_month)} d&apos;Open Box
        per només {euros(next.price_cents - p.price_cents)} més al mes. També pots reservar una sessió solta (12 €).
      </p>
      <Link href="/perfil" className="inline-block mt-2 text-sm font-semibold text-r5blue">Veure tarifes →</Link>
    </section>
  );
}

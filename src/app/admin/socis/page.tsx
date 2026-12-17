import { MemberList } from "@/components/coach/MemberList";
import { getMembers, getPlans } from "@/lib/repo";
import { euros } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminSocis() {
  const [members, plans] = await Promise.all([getMembers(), getPlans()]);
  const active = members.filter((m) => m.active);
  const mrr = active.reduce((a, m) => a + (plans.find((p) => p.id === m.plan_id)?.price_cents ?? 0), 0);
  const noPlan = active.filter((m) => !m.plan_id).length;
  const box = "bg-white rounded-2xl p-4";
  return (
    <>
      <h1 className="font-display font-extrabold text-4xl uppercase">Socis</h1>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Socis actius</div><div className="font-display font-extrabold text-3xl">{active.length}</div></div>
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Quotes / mes</div><div className="font-display font-extrabold text-3xl">{euros(mrr)}</div></div>
        <div className={box}><div className="text-muted text-xs">Sense tarifa</div><div className="font-display font-extrabold text-3xl">{noPlan}</div></div>
        <div className={box}><div className="text-muted text-xs">De baixa</div><div className="font-display font-extrabold text-3xl">{members.length - active.length}</div></div>
      </div>
      <MemberList members={members} plans={plans} allowRole />
    </>
  );
}

import { updateMemberAction } from "@/app/actions";
import { getMembers, getPlans } from "@/lib/repo";
import { euros } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminSocis() {
  const [members, plans] = await Promise.all([getMembers(), getPlans()]);
  const mrr = members.reduce((a, m) => a + (plans.find((p) => p.id === m.plan_id)?.price_cents ?? 0), 0);
  return (
    <>
      <h1 className="font-display font-extrabold text-4xl uppercase">Socis</h1>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Socis</div><div className="font-display font-extrabold text-3xl">{members.length}</div></div>
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Quotes / mes</div><div className="font-display font-extrabold text-3xl">{euros(mrr)}</div></div>
      </div>
      <p className="text-xs text-muted">Els socis es donen d&apos;alta sols entrant amb el seu correu. Aquí els assignes la tarifa.</p>
      <div className="flex flex-col gap-2">
        {members.map((m) => (
          <form key={m.id} action={updateMemberAction} className="bg-white rounded-2xl p-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={m.id} />
            <div className="flex-1 min-w-40 font-semibold">{m.full_name}{m.role === "staff" && <span className="ml-2 text-xs text-r5red">staff</span>}</div>
            <select name="plan_id" defaultValue={m.plan_id ?? ""} className="h-10 rounded-xl border border-slate-300 px-2 bg-white text-sm">
              <option value="">Sense tarifa</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {euros(p.price_cents)}</option>)}
            </select>
            <label className="text-xs text-muted flex items-center gap-1">Soltes
              <input name="extra_credits" type="number" min={0} defaultValue={m.extra_credits} className="w-16 h-10 rounded-xl border border-slate-300 px-2 text-sm" />
            </label>
            <button className="h-10 px-3 rounded-xl bg-navy text-white text-sm font-semibold">Desar</button>
          </form>
        ))}
      </div>
    </>
  );
}

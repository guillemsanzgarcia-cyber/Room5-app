import { updateMemberAction } from "@/app/actions";
import { getActivity, getMembers, getPlans } from "@/lib/repo";
import { euros } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminSocis() {
  const [members, plans, activity] = await Promise.all([getMembers(), getPlans(), getActivity()]);
  const days = (iso: string | null) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400_000) : null);
  const cooling = activity
    .map((a) => ({ ...a, ago: days(a.last_visit) }))
    .filter((a) => a.ago == null || a.ago >= 10 || (a.prev30 >= 4 && a.last30 < a.prev30 / 2))
    .sort((a, b) => (b.ago ?? 999) - (a.ago ?? 999));
  const wa = (phone: string, name: string) => {
    const n = phone.replace(/\D/g, "");
    const intl = n.length === 9 ? "34" + n : n;
    const text = `Hola ${name.split(" ")[0]}! Fa dies que no et veiem pel box 😊 Tot bé? T'esperem a la propera classe 💪`;
    return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
  };
  const mrr = members.reduce((a, m) => a + (plans.find((p) => p.id === m.plan_id)?.price_cents ?? 0), 0);
  return (
    <>
      <h1 className="font-display font-extrabold text-4xl uppercase">Socis</h1>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Socis</div><div className="font-display font-extrabold text-3xl">{members.length}</div></div>
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Quotes / mes</div><div className="font-display font-extrabold text-3xl">{euros(mrr)}</div></div>
      </div>
      <section className="bg-white rounded-2xl p-4">
        <h2 className="font-display font-bold text-xl uppercase">Socis que s&apos;enfreden</h2>
        <p className="text-xs text-muted">Fa 10 dies o més que no venen, o aquest mes venen menys de la meitat que l&apos;anterior.</p>
        {cooling.length === 0 ? <p className="text-sm text-muted mt-2">Cap. Tothom ve amb regularitat 👏</p> : (
          <ul className="mt-2">
            {cooling.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2 border-t border-slate-100 text-sm">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{a.full_name}</div>
                  <div className="text-xs text-muted">
                    {a.ago == null ? "No ha vingut mai des de l'app" : `Última vegada fa ${a.ago} dies`} · {a.last30} entrenos els últims 30 dies (abans {a.prev30})
                  </div>
                </div>
                {a.phone ? (
                  <a href={wa(a.phone, a.full_name)} target="_blank" rel="noreferrer" className="h-9 px-3 rounded-xl bg-[#25D366] text-white text-xs font-bold grid place-items-center">WhatsApp</a>
                ) : <span className="text-xs text-muted">sense telèfon</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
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
            <label className="text-xs text-muted flex items-center gap-1" title="Pot entrar a Admin: carregar WOD, horari, socis">
              <input type="checkbox" name="staff" defaultChecked={m.role === "staff"} className="accent-r5red w-4 h-4" /> Staff
            </label>
            <button className="h-10 px-3 rounded-xl bg-navy text-white text-sm font-semibold">Desar</button>
          </form>
        ))}
      </div>
    </>
  );
}

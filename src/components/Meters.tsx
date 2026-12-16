import type { Me } from "@/lib/types";

function Meter({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const left = limit == null ? null : Math.max(0, limit - used);
  return (
    <div className="flex-1 bg-navy-2 rounded-2xl p-4">
      <div className="text-xs text-soft">{label}</div>
      <div className="font-display font-extrabold text-3xl mt-1">{left == null ? "∞" : left}</div>
      <div className="text-xs text-soft">{left == null ? "il·limitades" : `de ${limit} aquest mes`}</div>
    </div>
  );
}

export function Meters({ me }: { me: Me }) {
  return (
    <div className="bg-navy text-white rounded-3xl p-5">
      <div className="flex items-baseline justify-between">
        <div className="text-soft text-sm">Tarifa</div>
        <div className="font-display font-bold text-xl uppercase">{me.plan?.name ?? "Sense tarifa"}</div>
      </div>
      <div className="flex gap-3 mt-3">
        <Meter label="Classes dirigides" used={me.usedGuided} limit={me.plan ? me.plan.guided_per_month : 0} />
        <Meter label="Open Box" used={me.usedOpen} limit={me.plan ? me.plan.open_per_month : 0} />
      </div>
      {me.extra_credits > 0 && <div className="text-xs text-soft mt-3">+ {me.extra_credits} sessions soltes</div>}
    </div>
  );
}

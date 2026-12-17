"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addSaleAction, chargeQuotaAction, friendPromoAction, sellSessionsAction, voidPaymentAction } from "@/app/actions";
import type { Member, Payment, QuotaRow } from "@/lib/types";
import { useToast } from "./Toast";

const eur = (c: number) => new Intl.NumberFormat("ca-ES", { style: "currency", currency: "EUR" }).format(c / 100);
const METHOD_LABEL: Record<string, string> = { efectiu: "Efectiu", bizum: "Bizum", targeta: "Targeta", domiciliacio: "Domiciliació", transferencia: "Transferència" };
const METHOD_ICON: Record<string, string> = { efectiu: "💶", bizum: "📱", targeta: "💳", domiciliacio: "🏦", transferencia: "🔁" };
const CONCEPT_LABEL: Record<string, string> = { quota: "Quota", sessio_solta: "Sessió solta", personal: "Entrenament personal", botiga: "Botiga", altres: "Altres" };
const DESK_METHODS = ["efectiu", "bizum", "targeta", "transferencia"] as const;
const hhmm = (iso: string) => new Intl.DateTimeFormat("ca-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const dmy = (iso: string) => new Intl.DateTimeFormat("ca-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short" }).format(new Date(iso));

type Tab = "quotes" | "cobrar" | "moviments";

function MethodPicker({ onPick, disabled, methods = DESK_METHODS }: { onPick: (m: string) => void; disabled?: boolean; methods?: readonly string[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {methods.map((m) => (
        <button key={m} disabled={disabled} onClick={() => onPick(m)}
          className="h-12 rounded-xl bg-bg font-semibold text-sm active:scale-[.97] transition-transform disabled:opacity-40">
          {METHOD_ICON[m]} {METHOD_LABEL[m]}
        </button>
      ))}
    </div>
  );
}

export function CashDesk({ period, periodLabel, quotas, today, month, members }: {
  period: string; periodLabel: string; quotas: QuotaRow[]; today: Payment[]; month: Payment[]; members: Member[];
}) {
  const router = useRouter();
  const { show, node } = useToast();
  const [tab, setTab] = useState<Tab>("quotes");
  const [pending, start] = useTransition();
  const run = (p: Promise<{ ok: boolean; message: string }>, after?: () => void) =>
    start(async () => { const r = await p; show(r); if (r.ok) { after?.(); router.refresh(); } });

  // ---- quotes
  const [qf, setQf] = useState<"pendents" | "pagades" | "totes">("pendents");
  const [qq, setQq] = useState("");
  const [charging, setCharging] = useState<string | null>(null);
  const paidCount = quotas.filter((q) => q.paid).length;
  const paidSum = quotas.reduce((a, q) => a + (q.paid?.amount_cents ?? 0), 0);
  const dueSum = quotas.filter((q) => !q.paid).reduce((a, q) => a + q.due_cents, 0);
  const qList = quotas.filter((q) => (qf === "totes" ? true : qf === "pagades" ? !!q.paid : !q.paid))
    .filter((q) => !qq.trim() || q.name.toLowerCase().includes(qq.trim().toLowerCase()));

  // ---- cobrar
  const active = useMemo(() => members.filter((m) => m.active).sort((a, b) => a.full_name.localeCompare(b.full_name)), [members]);
  const [who, setWho] = useState("");
  const [concept, setConcept] = useState<"sessio_solta" | "personal" | "botiga" | "altres">("sessio_solta");
  const [qty, setQty] = useState(1);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [fa, setFa] = useState(""); const [fb, setFb] = useState("");
  const saleEuros = concept === "sessio_solta" ? qty * 12 : concept === "personal" ? qty * 35 : Number(amount.replace(",", ".")) || 0;
  const charge = (m: string) => {
    if (concept === "sessio_solta") {
      if (!who) return show({ ok: false, message: "Tria el soci: les sessions se li sumen a ell" });
      run(sellSessionsAction(who, qty, m), () => setQty(1));
    } else {
      run(addSaleAction({ user_id: who || null, euros: saleEuros, method: m, concept, note: concept === "personal" && qty > 1 ? `${qty} sessions ${note}` : note }), () => { setAmount(""); setNote(""); setQty(1); });
    }
  };

  // ---- moviments
  const live = (l: Payment[]) => l.filter((p) => p.status === "pagat");
  const byMethod = (l: Payment[]) => DESK_METHODS.concat(["domiciliacio"] as never).map((m) => [m, live(l).filter((p) => p.method === m).reduce((a, p) => a + p.amount_cents, 0)] as const).filter(([, v]) => v > 0);
  const todaySum = live(today).reduce((a, p) => a + p.amount_cents, 0);
  const monthSum = live(month).reduce((a, p) => a + p.amount_cents, 0);
  const cashToday = live(today).filter((p) => p.method === "efectiu").reduce((a, p) => a + p.amount_cents, 0);

  const sel = "h-12 rounded-xl border border-slate-300 px-3 bg-white text-base text-navy w-full";

  return (
    <div className="flex flex-col gap-4">
      {/* Resum */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Avui</div><div className="font-display font-extrabold text-3xl">{eur(todaySum)}</div></div>
        <div className="bg-navy text-white rounded-2xl p-4"><div className="text-soft text-xs">Efectiu a caixa avui</div><div className="font-display font-extrabold text-3xl">{eur(cashToday)}</div></div>
        <div className="bg-white rounded-2xl p-4"><div className="text-muted text-xs">Cobrat {periodLabel}</div><div className="font-display font-extrabold text-3xl">{eur(monthSum)}</div></div>
        <div className="bg-white rounded-2xl p-4"><div className="text-muted text-xs">Quotes pendents</div><div className="font-display font-extrabold text-3xl text-r5red">{eur(dueSum)}</div></div>
      </div>

      <div className="grid grid-cols-3 bg-white rounded-2xl p-1 gap-1">
        {([["quotes", `Quotes (${quotas.length - paidCount})`], ["cobrar", "Cobrar"], ["moviments", "Moviments"]] as const).map(([id, l]) => (
          <button key={id} onClick={() => setTab(id)} className={`h-11 rounded-xl text-sm font-semibold ${tab === id ? "bg-navy text-white" : "text-navy"}`}>{l}</button>
        ))}
      </div>

      {tab === "quotes" && (
        <div className="flex flex-col gap-3">
          <div className="bg-white rounded-2xl p-4">
            <div className="flex justify-between text-sm"><span>Quotes de {periodLabel}</span><b>{paidCount} de {quotas.length} pagades</b></div>
            <div className="mt-2 h-2.5 rounded-full bg-bg overflow-hidden"><div className="h-full bg-emerald-500 rounded-full" style={{ width: `${quotas.length ? (paidCount / quotas.length) * 100 : 0}%` }} /></div>
            <div className="mt-1 text-xs text-muted">{eur(paidSum)} cobrat · {eur(dueSum)} per cobrar</div>
          </div>
          <input value={qq} onChange={(e) => setQq(e.target.value)} type="search" placeholder="Busca un soci…" className="h-12 rounded-2xl border border-slate-200 bg-white px-4 text-base" />
          <div className="flex gap-2">
            {(["pendents", "pagades", "totes"] as const).map((f) => (
              <button key={f} onClick={() => setQf(f)} className={`h-9 px-4 rounded-full text-sm font-semibold capitalize ${qf === f ? "bg-navy text-white" : "bg-white"}`}>{f}</button>
            ))}
          </div>
          {qList.length === 0 && <p className="bg-white rounded-2xl p-6 text-center text-muted">{qf === "pendents" ? "Tothom ha pagat aquest mes 🎉" : "Cap quota."}</p>}
          <ul className="flex flex-col gap-2 md:grid md:grid-cols-2">
            {qList.map((q) => (
              <li key={q.user_id} className="bg-white rounded-2xl p-3 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{q.name}</div>
                    <div className="text-xs text-muted">{q.plan_name}{q.pct > 0 && <span className="ml-1 text-emerald-700 font-semibold">· −{q.pct}% porta un amic</span>}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-display font-bold text-xl">{eur(q.paid?.amount_cents ?? q.due_cents)}</div>
                    {q.pct > 0 && !q.paid && <div className="text-xs text-muted line-through">{eur(q.price_cents)}</div>}
                  </div>
                  {q.paid ? (
                    <span className="h-9 px-3 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold grid place-items-center" title={`${METHOD_LABEL[q.paid.method]} · ${dmy(q.paid.created_at)}`}>
                      {METHOD_ICON[q.paid.method]} Pagada
                    </span>
                  ) : (
                    <button onClick={() => setCharging(charging === q.user_id ? null : q.user_id)}
                      className={`h-10 px-4 rounded-xl text-sm font-bold ${charging === q.user_id ? "bg-navy text-white" : "bg-r5red text-white"}`}>
                      {charging === q.user_id ? "Tancar" : "Cobrar"}
                    </button>
                  )}
                </div>
                {charging === q.user_id && !q.paid && (
                  <MethodPicker disabled={pending} onPick={(m) => run(chargeQuotaAction(q.user_id, period, m, q.due_cents), () => setCharging(null))} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "cobrar" && (
        <div className="flex flex-col gap-4">
          <section className="bg-white rounded-2xl p-4 flex flex-col gap-3">
            <h2 className="font-display font-bold text-xl uppercase">Nou cobrament</h2>
            <label className="flex flex-col gap-1 text-xs text-muted">Soci {concept !== "sessio_solta" && "(opcional)"}
              <select value={who} onChange={(e) => setWho(e.target.value)} className={sel}>
                <option value="">{concept === "sessio_solta" ? "Tria un soci…" : "Sense soci (venda de taulell)"}</option>
                {active.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {([["sessio_solta", "Sessió solta", "12 €"], ["personal", "Entrenament personal", "35 €"], ["botiga", "Botiga", "import"], ["altres", "Altres", "import"]] as const).map(([id, l, sub]) => (
                <button key={id} onClick={() => setConcept(id)}
                  className={`rounded-xl p-3 text-left border-2 ${concept === id ? "border-navy bg-bg" : "border-transparent bg-bg/60"}`}>
                  <div className="font-semibold text-sm">{l}</div><div className="text-xs text-muted">{sub}</div>
                </button>
              ))}
            </div>
            {(concept === "sessio_solta" || concept === "personal") ? (
              <div className="flex items-center gap-3">
                <span className="flex-1 text-sm">Quantitat</span>
                <button onClick={() => setQty(Math.max(1, qty - 1))} className="w-11 h-11 rounded-xl bg-bg text-xl font-bold">−</button>
                <span className="w-8 text-center font-display font-bold text-2xl">{qty}</span>
                <button onClick={() => setQty(Math.min(20, qty + 1))} className="w-11 h-11 rounded-xl bg-navy text-white text-xl font-bold">+</button>
              </div>
            ) : (
              <div className="grid grid-cols-[1fr_2fr] gap-2">
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="Import €" className={sel} />
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Què és? (p. ex. samarreta)" className={sel} />
              </div>
            )}
            <div className="flex items-center justify-between pt-1 border-t border-slate-100">
              <span className="text-sm text-muted">Total</span>
              <span className="font-display font-extrabold text-3xl">{eur(Math.round(saleEuros * 100))}</span>
            </div>
            <div className="text-xs text-muted -mb-1">Com paga?</div>
            <MethodPicker disabled={pending || saleEuros <= 0} onPick={charge} />
          </section>

          <section className="bg-white rounded-2xl p-4 flex flex-col gap-3">
            <h2 className="font-display font-bold text-xl uppercase">Porta un amic 🤝</h2>
            <p className="text-xs text-muted -mt-2">50 % de descompte de la quota de {periodLabel} per als dos.</p>
            <div className="grid sm:grid-cols-2 gap-2">
              <select value={fa} onChange={(e) => setFa(e.target.value)} className={sel}>
                <option value="">Qui el porta…</option>
                {active.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </select>
              <select value={fb} onChange={(e) => setFb(e.target.value)} className={sel}>
                <option value="">L&apos;amic nou…</option>
                {active.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </select>
            </div>
            <button disabled={pending || !fa || !fb} onClick={() => run(friendPromoAction(fa, fb, period), () => { setFa(""); setFb(""); })}
              className="h-12 rounded-2xl bg-emerald-600 text-white font-bold disabled:opacity-40">Aplicar la promo</button>
          </section>
        </div>
      )}

      {tab === "moviments" && (
        <div className="flex flex-col gap-3">
          {[["Avui", today], [`Tot ${periodLabel}`, month]].map(([title, list]) => {
            const l = list as Payment[];
            return (
              <section key={title as string} className="bg-white rounded-2xl p-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-display font-bold text-xl uppercase">{title as string}</h2>
                  <b>{eur(live(l).reduce((a, p) => a + p.amount_cents, 0))}</b>
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {byMethod(l).map(([m, v]) => <span key={m} className="text-xs bg-bg rounded-full px-3 py-1">{METHOD_ICON[m]} {METHOD_LABEL[m]} <b>{eur(v)}</b></span>)}
                </div>
                {title === "Avui" && (
                  l.length === 0 ? <p className="text-sm text-muted mt-3">Encara no hi ha cap cobrament avui.</p> : (
                    <ul className="mt-2 divide-y divide-slate-100">
                      {l.map((p) => (
                        <li key={p.id} className={`flex items-center gap-3 py-2.5 text-sm ${p.status !== "pagat" ? "opacity-50 line-through" : ""}`}>
                          <span className="text-muted w-11">{hhmm(p.created_at)}</span>
                          <span className="flex-1 min-w-0">
                            <span className="block font-semibold truncate">{p.name ?? "Venda de taulell"}</span>
                            <span className="block text-xs text-muted truncate">{CONCEPT_LABEL[p.concept]}{p.qty > 1 && ` ×${p.qty}`}{p.note && ` · ${p.note}`} · {METHOD_ICON[p.method]} {METHOD_LABEL[p.method]}</span>
                          </span>
                          <b>{eur(p.amount_cents)}</b>
                          {p.status === "pagat" && (
                            <button onClick={() => { if (confirm("Anul·lar aquest cobrament?")) run(voidPaymentAction(p.id)); }} className="text-xs text-muted underline">anul·lar</button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </section>
            );
          })}
        </div>
      )}
      {node}
    </div>
  );
}

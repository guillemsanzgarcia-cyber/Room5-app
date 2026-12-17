import Link from "next/link";
import { CashDesk } from "@/components/coach/CashDesk";
import { getMembers, getPayments, getQuotas } from "@/lib/repo";
import { madridDate, madridToDate } from "@/lib/time";

export const dynamic = "force-dynamic";

function shift(period: string, n: number) {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

export default async function Caixa({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const today = madridDate();
  const current = today.slice(0, 8) + "01";
  const mes = (await searchParams).mes;
  const period = mes && /^\d{4}-\d{2}-01$/.test(mes) ? mes : current;
  const label = new Intl.DateTimeFormat("ca-ES", { timeZone: "UTC", month: "long" }).format(new Date(period + "T12:00:00Z"));
  const [quotas, todayList, month, members] = await Promise.all([
    getQuotas(period),
    getPayments(madridToDate(today, "00:00"), madridToDate(today, "23:59:59")),
    getPayments(madridToDate(period, "00:00"), madridToDate(shift(period, 1), "00:00")),
    getMembers(),
  ]);
  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 font-display font-extrabold text-4xl uppercase">Caixa</h1>
        <Link href={`/admin/caixa?mes=${shift(period, -1)}`} className="w-11 h-11 rounded-full bg-white grid place-items-center" aria-label="Mes anterior">←</Link>
        <span className="font-semibold capitalize w-24 text-center">{label}</span>
        <Link href={`/admin/caixa?mes=${shift(period, 1)}`} className="w-11 h-11 rounded-full bg-white grid place-items-center" aria-label="Mes següent">→</Link>
      </div>
      <CashDesk key={period} period={period} periodLabel={label} quotas={quotas} today={todayList} month={month} members={members} />
    </>
  );
}

import { notFound } from "next/navigation";
import { BackHeader } from "@/components/coach/BackHeader";
import { Roster } from "@/components/coach/Roster";
import { getMembers, getRoster, getSession } from "@/lib/repo";
import { dayLabel, hhmm, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [s, rows, members] = await Promise.all([getSession(id), getRoster(id), getMembers()]);
  if (!s) notFound();
  const day = madridDate(new Date(s.starts_at));
  return (
    <>
      <BackHeader title={s.title ?? s.class_name} sub={`${dayLabel(day, { weekday: "long", day: "numeric", month: "short" })} · ${hhmm(s.starts_at)}–${hhmm(s.ends_at)} · ${s.space}`} back={`/entrenador?day=${day}`} />
      {s.cancelled && <p className="bg-rose-50 text-r5red rounded-2xl p-3 text-sm font-semibold">Aquesta classe està anul·lada.</p>}
      <Roster key={rows.map((r) => r.booking_id).join()} sessionId={s.id} rows={rows} members={members} capacity={s.capacity} />
    </>
  );
}

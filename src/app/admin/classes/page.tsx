import { WeekCalendar, type CalSession } from "@/components/WeekCalendar";
import { getClassTypes, getSessions } from "@/lib/repo";
import { addDays, dayLabel, madridDate, mondayOf } from "@/lib/time";

export const dynamic = "force-dynamic";

const minOfDay = (iso: string) => {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return Number(p.slice(0, 2)) * 60 + Number(p.slice(3, 5));
};

export default async function AdminClasses({ searchParams }: { searchParams: Promise<{ week?: string; day?: string }> }) {
  const sp = await searchParams;
  const monday = sp.week ?? mondayOf(sp.day ?? madridDate());
  const [sessions, types] = await Promise.all([getSessions(monday, 7, true), getClassTypes()]);
  const days = Array.from({ length: 6 }, (_, i) => {
    const iso = addDays(monday, i);
    return {
      iso,
      num: Number(iso.slice(8)),
      short: dayLabel(iso, { weekday: "short" }).replace(".", ""),
      long: dayLabel(iso, { weekday: "short", day: "numeric" }).replace(".", ""),
    };
  });
  const cal: CalSession[] = sessions.map((s) => ({
    id: s.id, day: madridDate(new Date(s.starts_at)), startMin: minOfDay(s.starts_at), endMin: minOfDay(s.ends_at) || 24 * 60,
    class_type_id: s.class_type_id, name: s.class_name, title: s.title, color: s.color, space: s.space,
    capacity: s.capacity, booked: s.booked, cancelled: s.cancelled, kind: s.kind,
  }));
  return (
    <WeekCalendar days={days} sessions={cal} types={types} monday={monday} today={madridDate()}
      prevHref={`/admin/classes?week=${addDays(monday, -7)}`} nextHref={`/admin/classes?week=${addDays(monday, 7)}`}
      weekLabel={`Setmana del ${dayLabel(monday, { day: "numeric", month: "short" })}`} />
  );
}

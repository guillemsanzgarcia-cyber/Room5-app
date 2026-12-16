import { DayStrip } from "@/components/DayStrip";
import { WodCard } from "@/components/WodCard";
import { getClassTypes, getWods } from "@/lib/repo";
import { dayLabel, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function WodPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const day = (await searchParams).day ?? madridDate();
  const [wods, types] = await Promise.all([getWods(day), getClassTypes()]);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-extrabold text-4xl uppercase">WOD</h1>
      <DayStrip selected={day} base="/wod" days={7} />
      <h2 className="font-semibold first-letter:uppercase text-muted">{dayLabel(day)}</h2>
      {wods.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 text-center text-muted">Encara no hi ha WOD publicat per aquest dia.</div>
      ) : (
        wods.map((w) => {
          const t = types.find((x) => x.id === w.class_type_id);
          return <WodCard key={w.id} w={w} name={t?.name ?? ""} color={t?.color ?? "#000"} />;
        })
      )}
    </div>
  );
}

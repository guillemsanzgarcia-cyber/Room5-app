import Link from "next/link";
import { addSessionAction } from "@/app/actions";
import { SessionFields } from "@/components/SessionForm";
import { getClassTypes } from "@/lib/repo";
import { madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function NovaClasse({ searchParams }: { searchParams: Promise<{ day?: string; error?: string }> }) {
  const sp = await searchParams;
  const types = await getClassTypes();
  return (
    <>
      <Link href="/admin/classes" className="text-r5blue text-sm font-semibold">← Horari</Link>
      <h1 className="font-display font-extrabold text-4xl uppercase">Afegir classe</h1>
      <p className="text-sm text-muted -mt-2">Per a un dia concret: una classe extra, un esdeveniment o un canvi de cap de setmana.</p>
      {sp.error && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm">{sp.error}</div>}
      <form action={addSessionAction} className="bg-white rounded-2xl p-5 flex flex-col gap-3">
        <SessionFields types={types} d={{ day: sp.day ?? madridDate(), start: "10:00", end: "11:00", class_type_id: "event", title: "", space: "Principal", capacity: 12 }} />
        <button className="h-12 rounded-xl bg-r5red text-white font-semibold">Afegir</button>
      </form>
    </>
  );
}

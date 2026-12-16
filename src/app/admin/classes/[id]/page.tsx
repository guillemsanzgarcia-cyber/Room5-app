import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelSessionAction, restoreSessionAction, updateSessionAction } from "@/app/actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { SessionFields } from "@/components/SessionForm";
import { getAttendees, getClassTypes, getSession } from "@/lib/repo";
import { hhmm, madridDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function EditClasse({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const [s, types, people] = await Promise.all([getSession(id), getClassTypes(), getAttendees(id)]);
  if (!s) notFound();
  const day = madridDate(new Date(s.starts_at));

  return (
    <>
      <Link href={`/admin/classes?day=${day}`} className="text-r5blue text-sm font-semibold">← Horari</Link>
      <h1 className="font-display font-extrabold text-4xl uppercase">{s.class_name}</h1>
      {s.cancelled && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm font-semibold">Aquesta classe està anul·lada.</div>}
      {sp.error && <div className="bg-red-50 text-r5red rounded-xl p-3 text-sm">{sp.error}</div>}
      {sp.ok && <div className="bg-emerald-50 text-emerald-800 rounded-xl p-3 text-sm">Fet ✔</div>}

      <form action={updateSessionAction} className="bg-white rounded-2xl p-5 flex flex-col gap-3">
        <input type="hidden" name="id" value={s.id} />
        <SessionFields types={types} d={{ day, start: hhmm(s.starts_at), end: hhmm(s.ends_at), class_type_id: s.class_type_id, title: s.title ?? "", space: s.space, capacity: s.capacity }} />
        <button className="h-12 rounded-xl bg-navy text-white font-semibold">Desar canvis</button>
        {s.booked > 0 && <p className="text-xs text-muted">Les {s.booked} persones apuntades es mantenen a la classe amb el nou horari.</p>}
      </form>

      <section className="bg-white rounded-2xl p-5">
        <h2 className="font-semibold mb-1">Apuntats ({people.length}/{s.capacity})</h2>
        <p className="text-sm text-muted">{people.length ? people.join(", ") : "Ningú encara."}</p>
      </section>

      {s.cancelled ? (
        <form action={restoreSessionAction}>
          <input type="hidden" name="id" value={s.id} />
          <button className="h-11 px-4 rounded-xl bg-white font-semibold">Recuperar la classe</button>
        </form>
      ) : (
        <form action={cancelSessionAction}>
          <input type="hidden" name="id" value={s.id} />
          <input type="hidden" name="day" value={day} />
          <ConfirmButton message={`Segur que vols anul·lar aquesta classe? ${people.length ? `Es tornarà la sessió a ${people.length} persones.` : ""}`}
            className="h-11 px-4 rounded-xl bg-r5red text-white font-semibold">Anul·lar classe</ConfirmButton>
        </form>
      )}
    </>
  );
}

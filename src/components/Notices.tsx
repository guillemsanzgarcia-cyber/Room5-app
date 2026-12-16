import { markNoticesReadAction } from "@/app/actions";
import type { Notice } from "@/lib/types";

export function Notices({ list }: { list: Notice[] }) {
  const unread = list.filter((n) => !n.read);
  if (!unread.length) return null;
  return (
    <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col gap-2">
      {unread.slice(0, 3).map((n) => <div key={n.id} className="text-sm">🔔 {n.body}</div>)}
      <form action={markNoticesReadAction}><button className="text-xs font-semibold text-amber-900 underline">Entesos</button></form>
    </section>
  );
}

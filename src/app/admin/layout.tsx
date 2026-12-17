import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/repo";

const LINKS = [
  { href: "/admin", label: "Avui" },
  { href: "/admin/wod", label: "Carregar WOD" },
  { href: "/admin/classes", label: "Horari" },
  { href: "/admin/horari-habitual", label: "Horari habitual" },
  { href: "/admin/caixa", label: "Caixa" },
  { href: "/admin/socis", label: "Socis" },
  { href: "/entrenador/alta", label: "Nova alta" },
  { href: "/entrenador/fitxar", label: "Fitxatges" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (me?.role !== "staff") redirect("/");
  return (
    <div className="flex flex-col gap-4">
      <div className="text-xs font-bold uppercase tracking-wide text-r5red">Administració</div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="shrink-0 px-4 h-9 grid place-items-center rounded-full bg-white text-sm font-semibold">{l.label}</Link>
        ))}
      </div>
      {children}
    </div>
  );
}

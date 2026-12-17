"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sectionFor } from "@/lib/adminNav";

/** Capçalera de cada secció de gestió: tornar (mòbil) i subpestanyes */
export function AdminSubnav() {
  const path = usePathname();
  const sec = sectionFor(path);
  if (!sec) return null;
  const tabActive = (href: string) => sec.tabs.filter((t) => path.startsWith(t.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href === href;
  return (
    <div className="flex flex-col gap-3">
      <Link href="/entrenador" className="md:hidden self-start h-9 pl-2 pr-3 rounded-full bg-white text-sm font-semibold flex items-center gap-1">‹ Gestió</Link>
      {sec.tabs.length > 0 && (
        <div className="flex gap-1 bg-white rounded-2xl p-1 self-start max-w-full overflow-x-auto no-scrollbar">
          {sec.tabs.map((t) => (
            <Link key={t.href} href={t.href}
              className={`shrink-0 h-10 px-4 rounded-xl grid place-items-center text-sm font-semibold ${tabActive(t.href) ? "bg-navy text-white" : "text-navy"}`}>
              {t.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

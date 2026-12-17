"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutAction } from "@/app/actions";
import { ADMIN_SECTIONS } from "@/lib/adminNav";

const ICONS: Record<string, string> = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  wod: "M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  admin: "M4 21V10M10 21V4M16 21v-7M22 21H2",
  coach: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12l2 2 4-4",
};

const TABS = [
  { href: "/", label: "Inici", icon: "home" },
  { href: "/reserves", label: "Reserves", icon: "cal" },
  { href: "/wod", label: "WOD", icon: "wod" },
  { href: "/perfil", label: "Perfil", icon: "user" },
];

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  );
}

export function Nav({ isStaff, name }: { isStaff: boolean; name: string }) {
  const path = usePathname();
  const coach = { href: "/entrenador", label: "Entrenador", icon: "coach" };
  const tabs = TABS;
  // Al mòbil: Inici, Reserves, WOD, Entrenador, Perfil (l'Admin complet s'obre des d'Entrenador)
  const mobileTabs = isStaff ? [TABS[0], TABS[1], TABS[2], coach, TABS[3]] : TABS;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const adminActive = (href: string) => {
    const best = ADMIN_SECTIONS.flatMap((s) => [s.href, ...s.match]).filter((h) => (h === "/admin" ? path === "/admin" : path.startsWith(h))).sort((a, b) => b.length - a.length)[0];
    const sec = ADMIN_SECTIONS.find((s) => s.href === href);
    return !!best && !!sec && (sec.href === best || sec.match.includes(best));
  };

  return (
    <>
      {/* Ordinador i tauleta gran: barra lateral */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col gap-1 bg-navy text-white px-4 py-6 sticky top-0 h-dvh overflow-y-auto no-scrollbar">
        <div className="flex items-center gap-3 px-2 pb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/escut.png" alt="" width={48} height={48} className="w-12 h-12" />
          <div>
            <div className="font-display font-extrabold text-2xl leading-none uppercase">Room 5</div>
            <div className="text-[11px] text-soft mt-1 whitespace-nowrap">Club Esportiu · Manresa</div>
          </div>
        </div>
        {tabs.map((t) => (
          <Link key={t.href} href={t.href}
            className={`flex items-center gap-3 h-12 px-3 rounded-xl font-semibold ${active(t.href) ? "bg-white text-navy" : "text-soft hover:bg-navy-2"}`}>
            <Icon d={ICONS[t.icon]} />{t.label}
          </Link>
        ))}
        {isStaff && (
          <>
            <div className="mt-5 mb-1 px-3 text-[11px] font-bold uppercase tracking-widest text-soft/70">Gestió</div>
            {ADMIN_SECTIONS.map((t) => (
              <Link key={t.id} href={t.href}
                className={`flex items-center gap-3 h-10 px-3 rounded-xl font-semibold text-[15px] ${adminActive(t.href) ? "bg-white text-navy" : "text-soft hover:bg-navy-2"}`}>
                <Icon d={t.icon} />{t.label}
              </Link>
            ))}
          </>
        )}
        <div className="flex-1" />
        <div className="text-xs text-soft px-2">{name}</div>
        <form action={signOutAction}><button className="text-xs text-soft underline px-2">Tancar sessió</button></form>
      </aside>

      {/* Mòbil: barra inferior */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 flex justify-around pb-[env(safe-area-inset-bottom)]">
        {mobileTabs.map((t) => (
          <Link key={t.href} href={t.href}
            className={`flex flex-col items-center gap-0.5 py-2 px-2 min-w-0 flex-1 text-[11px] font-semibold ${active(t.href) || (t.href === "/entrenador" && path.startsWith("/admin")) ? "text-r5red" : "text-muted"}`}>
            <Icon d={ICONS[t.icon]} />{t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}

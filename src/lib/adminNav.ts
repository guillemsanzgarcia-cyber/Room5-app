// Seccions de gestió (staff). Les fan servir el menú lateral, la pestanya Entrenador i les subpestanyes.
export type AdminSection = {
  id: string;
  label: string;
  sub: string;
  icon: string; // path SVG 24x24
  tone: string; // colors de la icona a les targetes
  href: string;
  tabs: { href: string; label: string }[];
  match: string[]; // rutes que pertanyen a la secció
};

export const ADMIN_SECTIONS: AdminSection[] = [
  { id: "avui", label: "Avui", sub: "Classes, quotes i avisos", href: "/admin",
    icon: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z", tone: "bg-[#E7EAF0] text-navy",
    tabs: [], match: ["/admin"] },
  { id: "estadistiques", label: "Estadístiques", sub: "Gràfics d'ingressos i ocupació", href: "/admin/estadistiques",
    icon: "M4 20V10M10 20V4M16 20v-8M22 20H2", tone: "bg-[#FDEBDD] text-[#B4501C]",
    tabs: [], match: ["/admin/estadistiques"] },
  { id: "horari", label: "Horari", sub: "Moure, anul·lar i afegir classes", href: "/admin/classes",
    icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", tone: "bg-[#FFF6D6] text-[#9A7A00]",
    tabs: [{ href: "/admin/classes", label: "Setmana" }, { href: "/admin/horari-habitual", label: "Horari habitual" }],
    match: ["/admin/classes", "/admin/horari-habitual"] },
  { id: "socis", label: "Socis", sub: "Tarifes, baixes i altes", href: "/admin/socis",
    icon: "M16 11a4 4 0 1 0-8 0M3 21c0-3.5 4-5.5 9-5.5s9 2 9 5.5", tone: "bg-[#E8F0FB] text-r5blue",
    tabs: [{ href: "/admin/socis", label: "Tots els socis" }, { href: "/admin/socis/alta", label: "Nova alta" }],
    match: ["/admin/socis"] },
  { id: "caixa", label: "Caixa", sub: "Quotes i cobraments", href: "/admin/caixa",
    icon: "M3 7h18v12H3zM3 11h18M7 15h3", tone: "bg-[#E6F6EF] text-[#137A4B]",
    tabs: [], match: ["/admin/caixa"] },
  { id: "wod", label: "WOD", sub: "Carregar l'entreno", href: "/admin/wod",
    icon: "M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12", tone: "bg-[#EAF6E3] text-[#3F7F1F]",
    tabs: [], match: ["/admin/wod"] },
  { id: "equip", label: "Equip", sub: "Fitxatges del staff", href: "/admin/equip",
    icon: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", tone: "bg-[#F1ECFA] text-[#6B44A8]",
    tabs: [], match: ["/admin/equip"] },
];

export function sectionFor(path: string): AdminSection | undefined {
  // la més específica primer (Avui és "/admin" exacte)
  return ADMIN_SECTIONS.filter((s) => s.id !== "avui").find((s) => s.match.some((m) => path.startsWith(m)))
    ?? (path === "/admin" ? ADMIN_SECTIONS[0] : undefined);
}

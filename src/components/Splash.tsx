"use client";
import { useEffect, useState } from "react";

/** Pantalla de benvinguda en obrir l'app (un cop per sessió) */
export function Splash() {
  const [hide, setHide] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    try { sessionStorage.setItem("r5splash", "1"); } catch {}
    const t1 = setTimeout(() => setHide(true), 900);
    const t2 = setTimeout(() => setGone(true), 1400);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  if (gone) return null;
  return (
    <div aria-hidden="true" className={`r5-splash fixed inset-0 z-[100] bg-navy text-white flex flex-col items-center justify-center gap-5 transition-opacity duration-500 ${hide ? "opacity-0 pointer-events-none" : "opacity-100"}`}>
      <div className="absolute w-[70vmin] h-[70vmin] rounded-full bg-r5red/20 blur-3xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/escut.png" alt="" width={160} height={160} fetchPriority="high" decoding="sync" className="relative r5-splash-logo w-40 h-40 drop-shadow-[0_10px_30px_rgba(0,0,0,.45)]" />
      <div className="relative text-center">
        <div className="font-display font-extrabold text-5xl uppercase leading-none tracking-wide">Room 5</div>
        <div className="mt-2 text-xs font-semibold uppercase tracking-[.3em] text-soft">Club Esportiu · Manresa</div>
      </div>
      <div className="absolute bottom-[calc(3rem+env(safe-area-inset-bottom))] w-24 h-1 rounded-full bg-white/10 overflow-hidden">
        <div className="r5-splash-bar h-full bg-r5red rounded-full" />
      </div>
    </div>
  );
}

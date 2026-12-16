"use client";
import { useEffect, useState } from "react";

/** "Comença d'aquí a 2 h 15 min" que es va actualitzant */
export function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const min = Math.max(0, Math.round((new Date(to).getTime() - now) / 60_000));
  if (min <= 0) return <span>Ja comença!</span>;
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  return <span>Comença d&apos;aquí a {d ? `${d} d ` : ""}{h ? `${h} h ` : ""}{!d ? `${m} min` : ""}</span>;
}

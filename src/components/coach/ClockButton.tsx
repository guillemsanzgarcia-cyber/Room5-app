"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clockAction } from "@/app/actions";
import { useToast } from "./Toast";

function since(iso: string) {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

/** Botó gran per fitxar entrada / sortida */
export function ClockButton({ openSince, compact = false }: { openSince: string | null; compact?: boolean }) {
  const router = useRouter();
  const { show, node } = useToast();
  const [on, setOn] = useState(openSince);
  const [, tick] = useState(0);
  const [pending, start] = useTransition();
  useEffect(() => setOn(openSince), [openSince]);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t); }, []);

  const toggle = () => {
    const prev = on;
    setOn(on ? null : new Date().toISOString());
    start(async () => {
      const r = await clockAction();
      if (!r.ok) { setOn(prev); show(r); } else { show({ ok: true, message: prev ? "Sortida fitxada. Bon descans! 👋" : "Entrada fitxada 💪" }); router.refresh(); }
    });
  };

  return (
    <>
      <button onClick={toggle} disabled={pending}
        className={`${compact ? "h-11 px-4 text-sm" : "w-full h-14 text-base"} rounded-2xl font-bold flex items-center justify-center gap-2 transition-colors ${on ? "bg-white text-navy" : "bg-r5red text-white"}`}>
        <span className={`w-2.5 h-2.5 rounded-full ${on ? "bg-emerald-500 animate-pulse" : "bg-white/80"}`} />
        {on ? `Dins · ${since(on)} · Fitxar sortida` : "Fitxar entrada"}
      </button>
      {node}
    </>
  );
}

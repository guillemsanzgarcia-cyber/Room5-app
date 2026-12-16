"use client";
import { useCallback, useState } from "react";
import type { ActionResult } from "@/app/actions";

/** Missatge flotant curt (correcte en blau fosc, error en vermell) */
export function useToast() {
  const [toast, setToast] = useState<ActionResult | null>(null);
  const show = useCallback((r: ActionResult) => {
    if (!r.message) return;
    setToast(r);
    setTimeout(() => setToast(null), 3500);
  }, []);
  const node = toast ? (
    <div role="status" className={`fixed z-50 bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 w-[min(92vw,26rem)] px-4 py-3 rounded-2xl text-sm font-semibold shadow-xl ${toast.ok ? "bg-navy text-white" : "bg-r5red text-white"}`}>
      {toast.message}
    </div>
  ) : null;
  return { show, node };
}

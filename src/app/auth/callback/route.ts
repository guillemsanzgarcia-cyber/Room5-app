import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase";

// L'enllaç del correu d'accés torna aquí
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const fail = (msg: string) => NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(msg)}`, req.url));

  if (p.get("error_description")) return fail(p.get("error_description")!);

  const sb = await supabaseServer();
  const code = p.get("code");
  const tokenHash = p.get("token_hash");
  if (code) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) {
      return fail("No s'ha pogut entrar amb aquest enllaç. Obre'l al mateix navegador on l'has demanat, o demana'n un de nou. (" + error.message + ")");
    }
  } else if (tokenHash) {
    const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type: (p.get("type") as EmailOtpType) ?? "email" });
    if (error) return fail("L'enllaç ha caducat o ja s'ha fet servir. Demana'n un de nou. (" + error.message + ")");
  } else {
    return fail("Enllaç incomplet. Demana'n un de nou.");
  }
  return NextResponse.redirect(new URL("/", req.url));
}

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
/** Sense claus de Supabase l'app funciona en MODE DEMO */
export const DEMO_MODE = !SUPABASE_URL || !SUPABASE_ANON_KEY;

/** Un sol client per petició, i l'usuari es consulta un sol cop (abans es feia 3-4 vegades per pàgina) */
export const supabaseServer = cache(async () => {
  const store = await cookies();
  const client = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // des d'un Server Component no es poden escriure cookies; el middleware ja ho fa
        }
      },
    },
  });
  const orig = client.auth.getUser.bind(client.auth);
  let once: ReturnType<typeof orig> | null = null;
  client.auth.getUser = ((jwt?: string) => (jwt ? orig(jwt) : (once ??= orig()))) as typeof client.auth.getUser;
  return client;
});

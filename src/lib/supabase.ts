import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import type { User } from "@supabase/supabase-js";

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
  // Identitat de l'usuari verificant el token aquí mateix (sense anar a Supabase a cada pàgina)
  const orig = client.auth.getUser.bind(client.auth);
  const fast = async () => {
    const { data, error } = await client.auth.getClaims();
    const c = data?.claims;
    if (error || !c?.sub) return { data: { user: null }, error };
    return { data: { user: { id: c.sub, email: (c.email as string | undefined) ?? "" } as User }, error: null };
  };
  let once: ReturnType<typeof fast> | null = null;
  client.auth.getUser = ((jwt?: string) => (jwt ? orig(jwt) : (once ??= fast()))) as unknown as typeof client.auth.getUser;
  return client;
});

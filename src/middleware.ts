import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Manté la sessió iniciada i envia a /login qui no ha entrat.
export async function middleware(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // MODE DEMO

  // Si Supabase torna l'enllaç d'accés a una altra pàgina (p. ex. "/"), el passem al callback
  const code = req.nextUrl.searchParams.get("code");
  const errDesc = req.nextUrl.searchParams.get("error_description");
  if ((code || errDesc) && !req.nextUrl.pathname.startsWith("/auth")) {
    const to = new URL("/auth/callback", req.url);
    req.nextUrl.searchParams.forEach((v, k) => to.searchParams.set(k, v));
    return NextResponse.redirect(to);
  }

  let res = NextResponse.next({ request: req });
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // getClaims verifica el token sense trucar a Supabase (més ràpid que getUser)
  const { data } = await sb.auth.getClaims();
  const path = req.nextUrl.pathname;
  const isPublic = path.startsWith("/login") || path.startsWith("/auth");
  if (!data?.claims?.sub && !isPublic) return NextResponse.redirect(new URL("/login", req.url));
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-touch-icon.png|manifest.webmanifest|sw.js|splash/|escut.png|favicon.png|icon-).*)"],
};

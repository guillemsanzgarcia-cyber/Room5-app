import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Barlow_Condensed, Inter } from "next/font/google";
import { Nav } from "@/components/Nav";
import { Splash } from "@/components/Splash";
import { getMe } from "@/lib/repo";
import { DEMO_MODE } from "@/lib/supabase";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const barlow = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-barlow" });

// Pantalles d'inici de l'iPhone (amplada, alçada, densitat)
const SPLASHES: [number, number, number][] = [
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [420, 912, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2], [360, 780, 3],
];

export const metadata: Metadata = {
  title: "Room5",
  description: "Reserves, WOD i botiga del club Room5 Manresa",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/favicon.png", apple: "/apple-touch-icon.png" },
  appleWebApp: {
    capable: true, title: "Room5", statusBarStyle: "black-translucent",
    startupImage: SPLASHES.map(([w, h, r]) => ({
      url: `/splash/${w * r}x${h * r}.png`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
    })),
  },
};
export const viewport: Viewport = { themeColor: "#0D1B2E", width: "device-width", initialScale: 1 };

async function NavServer() {
  const me = await getMe();
  return me ? <Nav isStaff={me.role === "staff"} name={me.full_name} /> : null;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ca" suppressHydrationWarning style={{ backgroundColor: "#0D1B2E" }} className={`${inter.variable} ${barlow.variable}`}>
      <head>
        <link rel="preload" as="image" href="/escut.png" fetchPriority="high" />
        <script dangerouslySetInnerHTML={{ __html: `try{if(sessionStorage.getItem("r5splash"))document.documentElement.classList.add("r5-nosplash")}catch(e){}` }} />
      </head>
      <body className="font-sans antialiased">
        <Splash />
        {DEMO_MODE && (
          <div className="bg-amber-300 text-navy text-center text-xs font-semibold py-1">
            MODE DEMO · dades de prova, res no es guarda
          </div>
        )}
        <div className="md:flex min-h-dvh">
          <Suspense fallback={null}><NavServer /></Suspense>
          <main className="flex-1 min-w-0 pb-24 md:pb-8">
            <div className="page mx-auto max-w-3xl px-4 md:px-8 pt-5">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}

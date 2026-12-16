import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { Nav } from "@/components/Nav";
import { getMe } from "@/lib/repo";
import { DEMO_MODE } from "@/lib/supabase";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const barlow = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-barlow" });

export const metadata: Metadata = {
  title: "Room5",
  description: "Reserves, WOD i botiga del club Room5 Manresa",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Room5", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#0D1B2E", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <html lang="ca" className={`${inter.variable} ${barlow.variable}`}>
      <body className="font-sans antialiased">
        {DEMO_MODE && (
          <div className="bg-amber-300 text-navy text-center text-xs font-semibold py-1">
            MODE DEMO · dades de prova, res no es guarda
          </div>
        )}
        <div className="md:flex min-h-dvh">
          {me && <Nav isStaff={me.role === "staff"} name={me.full_name} />}
          <main className="flex-1 min-w-0 pb-24 md:pb-8">
            <div className="page mx-auto max-w-3xl px-4 md:px-8 pt-5">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}

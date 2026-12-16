import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Tornar a una pestanya ja vista és instantani (es refresca sola després de reservar)
  experimental: { staleTimes: { dynamic: 30, static: 300 } },
};

export default nextConfig;

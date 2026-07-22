import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'qptrpysexyneubygcamg.supabase.co',
      },
    ],
  },
};

export default nextConfig;

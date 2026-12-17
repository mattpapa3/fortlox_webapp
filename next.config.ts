import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Public media is served as static assets. No API route reads it from disk.
  outputFileTracingExcludes: {
    "/api/**": ["./public/**/*"],
  },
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

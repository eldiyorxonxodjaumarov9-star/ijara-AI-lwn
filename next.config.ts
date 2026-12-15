import type { NextConfig } from "next";

/** NestJS backend yo'nalishlari (Next.js /api/sync va /api/ai dan alohida) */
const NEST_API_SEGMENTS = [
  "auth",
  "properties",
  "tenants",
  "contracts",
  "payments",
  "expenses",
  "maintenance",
  "notifications",
  "users",
  "dashboard",
  "reports",
  "settings",
  "uploads",
  "docs",
] as const;

const nextConfig: NextConfig = {
  output: "standalone",
  // Allow phone / LAN QR testing against this machine's Wi‑Fi IP in `next dev`.
  allowedDevOrigins: ["192.168.0.109", "127.0.0.1", "localhost"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  async rewrites() {
    // Optional external RobotRent proxy — only when ROBOTRENT_ORIGIN is set.
    // By default this monorepo serves local /robotrent pages and assets.
    const robotRentOrigin = process.env.ROBOTRENT_ORIGIN?.replace(/\/$/, "");
    const beforeFiles = robotRentOrigin
      ? [
          {
            source: "/robotrent",
            destination: `${robotRentOrigin}/robotrent`,
          },
          {
            source: "/robotrent/:path*",
            destination: `${robotRentOrigin}/robotrent/:path*`,
          },
        ]
      : [];

    const backend = process.env.BACKEND_URL?.replace(/\/$/, "");
    const afterFiles: { source: string; destination: string }[] = [];

    if (backend) {
      afterFiles.push({
        source: "/api/health",
        destination: `${backend}/health`,
      });

      for (const segment of NEST_API_SEGMENTS) {
        afterFiles.push(
          {
            source: `/api/${segment}`,
            destination: `${backend}/api/${segment}`,
          },
          {
            source: `/api/${segment}/:path*`,
            destination: `${backend}/api/${segment}/:path*`,
          }
        );
      }

      afterFiles.push(
        {
          source: "/uploads/:path*",
          destination: `${backend}/uploads/:path*`,
        },
        {
          source: "/health",
          destination: `${backend}/health`,
        }
      );
    }

    return { beforeFiles, afterFiles };
  },
};

export default nextConfig;

import type { NextConfig } from "next";

// cacheComponents is off on purpose: this app is almost entirely per-user and
// dynamic, and the classic rendering model keeps the build predictable.
// partialPrefetching requires cacheComponents, so it is off as well.
const nextConfig: NextConfig = {
  // web-push is a plain Node library; load it at run time instead of bundling it.
  serverExternalPackages: ["web-push"],
  cacheComponents: false,
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // YouTube's embedded player refuses to play (error 153) when the
          // page hides its referrer. Never change this to no-referrer or
          // same-origin. tests/headers.test.ts guards it.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;

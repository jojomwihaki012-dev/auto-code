import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Standalone output: the desktop shell (desktop/) runs the
     production server from `.next/standalone/server.js` as a local
     sidecar. `npm run start` is unaffected. */
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@mikraal/common"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        // The service worker is always checked for a new version.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default config;

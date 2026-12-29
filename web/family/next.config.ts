import type { NextConfig } from "next";

import { dataSource, routeExtensions } from "./lib/data-source";
import pkg from "./package.json" with { type: "json" };

// `pnpm dev` and `pnpm build` from web/ set MIKRAAL_DEPLOYMENT=local. Anything else is production.
const data = dataSource(process.env);

const config: NextConfig = {
  // Another folder for the tests against the real backend, so they never start a build with the fake data.
  distDir: process.env.MIKRAAL_DIST ?? ".next",
  // The two builds do not have the same routes, so each one checks only its own.
  typescript: { tsconfigPath: process.env.MIKRAAL_DIST ? "tsconfig.real.json" : "tsconfig.json" },
  transpilePackages: ["@mikraal/common"],
  poweredByHeader: false,
  pageExtensions: routeExtensions(data),
  // Inlined at build time: with `api`, the fake adapters and the fake server are dead code and are left out.
  // The public half of the push key, the one the server signs with. Without it there is no push, and the app says so.
  env: { NEXT_PUBLIC_MIKRAAL_DATA: data, NEXT_PUBLIC_APP_VERSION: pkg.version, NEXT_PUBLIC_PUSH_KEY: process.env.MIKRAAL_PUSH_VAPID_PUBLIC_KEY ?? "" },
  // `next dev` prints every address: the way back from the provider carries a code.
  logging: { incomingRequests: { ignore: [/^\/v1\//] } },
  // The app's own pages to sign up and recover the password, which are now the provider's: links kept from before.
  async redirects() {
    return ["/crear-cuenta", "/crear-cuenta/codigo", "/recuperar"].map((source) => ({ source, destination: "/entrar", permanent: false }));
  },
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

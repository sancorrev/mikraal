import type { NextConfig } from "next";

import { dataSource, routeExtensions } from "./lib/data-source";

// `pnpm dev:kraal` and `pnpm build:kraal` from web/ set MIKRAAL_DEPLOYMENT=local. Anything else is production.
const data = dataSource(process.env);

const config: NextConfig = {
  // Another folder for the tests against the real backend, so they never start a build with the invented data.
  distDir: process.env.MIKRAAL_DIST ?? ".next",
  // The two builds do not have the same routes, so each one checks only its own.
  typescript: { tsconfigPath: process.env.MIKRAAL_DIST ? "tsconfig.real.json" : "tsconfig.json" },
  transpilePackages: ["@mikraal/common"],
  poweredByHeader: false,
  pageExtensions: routeExtensions(data),
  // Inlined at build time: with `api`, the fake adapters are dead code and are left out.
  env: { NEXT_PUBLIC_MIKRAAL_DATA: data },
  // `next dev` prints every address: the way back from the provider carries a code, and a file's link is a credential.
  logging: { incomingRequests: { ignore: [/^\/v1\//, /^\/ajustes\/correo/] } },
};

export default config;

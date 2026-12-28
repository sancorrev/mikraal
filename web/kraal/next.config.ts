import type { NextConfig } from "next";

import { dataSource, routeExtensions } from "./lib/data-source";

// `pnpm dev:kraal` and `pnpm build:kraal` from web/ set MIKRAAL_DEPLOYMENT=local. Anything else is production.
const data = dataSource(process.env);

const config: NextConfig = {
  transpilePackages: ["@mikraal/common"],
  poweredByHeader: false,
  pageExtensions: routeExtensions(data),
  // Inlined at build time: with `api`, the fake adapters are dead code and are left out.
  env: { NEXT_PUBLIC_MIKRAAL_DATA: data },
};

export default config;

// After `next build` without MIKRAAL_DEPLOYMENT (production): neither the gallery, the simulator nor the fake server
// may be there, not as a route nor inside what the browser downloads. Run with `pnpm check:production`.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const build = join(dirname(fileURLToPath(import.meta.url)), "../.next");
const routes = Object.keys(JSON.parse(readFileSync(join(build, "server/app-paths-manifest.json"), "utf8")));
const devRoutes = routes.filter((route) => /galeria|simulador|fake/.test(route));

const scripts = readdirSync(join(build, "static"), { recursive: true }).filter((file) => file.endsWith(".js"));
const invented = /Brezo 214|marta\.ibanez|mikraal-kraal-scenario/;
const devScripts = scripts.filter((file) => invented.test(readFileSync(join(build, "static", file), "utf8")));

if (devRoutes.length > 0 || devScripts.length > 0 || routes.length === 0) {
  console.error("Development only, but in the production build:", { devRoutes, devScripts });
  process.exit(1);
}
console.log(`production build without invented data: ${routes.join(", ")}`);

export type DataSource = "fake" | "api";

/**
 * Which data a build uses, from its environment. Unset deployment means production, so forgetting it never
 * turns on the fake data; in production the fake data cannot be chosen at all.
 */
export function dataSource(env: Record<string, string | undefined>): DataSource {
  const deployment = env.MIKRAAL_DEPLOYMENT ?? "production";
  const data = env.MIKRAAL_DATA ?? (deployment === "production" ? "api" : "fake");
  if (data !== "fake" && data !== "api") throw new Error(`MIKRAAL_DATA must be fake or api, not ${data}`);
  if (deployment === "production" && data === "fake") {
    throw new Error("The fake data cannot be turned on in production (MIKRAAL_DEPLOYMENT=production).");
  }
  return data;
}

/**
 * Files that count as routes. The gallery, the simulator and the fake server are `*.dev.ts(x)`: outside a build
 * with fake data they are not routes at all, so there is nothing to turn on by mistake.
 */
export function routeExtensions(data: DataSource): string[] {
  return data === "fake" ? ["dev.tsx", "dev.ts", "tsx", "ts"] : ["tsx", "ts"];
}

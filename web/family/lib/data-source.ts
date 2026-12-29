/**
 * Which data a build uses, from its environment. Unset deployment means production, so forgetting it never
 * turns on the fake data; in production the fake data cannot be chosen at all.
 */
export function dataSource(env: Record<string, string | undefined>): "fake" | "api" {
  const deployment = env.MIKRAAL_DEPLOYMENT ?? "production";
  const data = env.MIKRAAL_DATA ?? (deployment === "production" ? "api" : "fake");
  if (data !== "fake" && data !== "api") throw new Error(`MIKRAAL_DATA must be fake or api, not ${data}`);
  if (deployment === "production" && data === "fake") {
    throw new Error("The fake data cannot be turned on in production (MIKRAAL_DEPLOYMENT=production).");
  }
  return data;
}

/**
 * Files that count as routes. The simulator, the pretend provider and the gallery are `*.dev.tsx`: outside a build with
 * fake data they are not routes at all, and nothing of them is sent to the browser.
 */
export function routeExtensions(data: "fake" | "api"): string[] {
  return data === "fake" ? ["dev.tsx", "dev.ts", "tsx", "ts"] : ["tsx", "ts"];
}

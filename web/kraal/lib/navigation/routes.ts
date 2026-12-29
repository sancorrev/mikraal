import type { Routes } from "./destinations";

/** The destinations with a screen. Each package adds here the ones it builds, and nothing else has to change. */
export const ROUTES = { applications: "/solicitudes", roster: "/censo", families: "/familias", documents: "/documentos" } as const satisfies Routes;

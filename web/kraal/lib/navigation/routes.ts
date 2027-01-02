import { ACTIVITIES } from "../activities/routes";
import { PAYMENTS } from "../payments/routes";
import type { Routes } from "./destinations";

/** The destinations with a screen. Each package adds here the ones it builds, and nothing else has to change. */
export const ROUTES = {
  home: "/",
  applications: "/solicitudes",
  roster: "/censo",
  families: "/familias",
  documents: "/documentos",
  communication: "/comunicacion",
  activities: ACTIVITIES,
  payments: PAYMENTS,
  settings: "/ajustes",
} as const satisfies Routes;

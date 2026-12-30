import type { Workspace } from "./types";

/**
 * Whether to offer what only the secretary and the group's coordination do with families and documents: types, texts and
 * invitations. The contract does not say it of the documents, but it gives the «families» destination to exactly
 * whoever may (docs/decisiones-abiertas.md, S370). It only decides what is shown: the server decides again.
 */
export const managesFamilies = ({ destinations }: Pick<Workspace, "destinations">) => destinations.includes("families");

/**
 * What the menu offers: the destinations of the server and, before them, «Inicio» for whoever has requests to answer. It
 * is made of them, so to anybody else it would say nothing, and they go straight to the first destination they have
 * (docs/decisiones-abiertas.md, S394).
 */
export const offeredDestinations = ({ destinations }: Pick<Workspace, "destinations">): readonly string[] =>
  destinations.includes("applications") ? ["home", ...destinations] : destinations;

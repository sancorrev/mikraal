import type { Workspace } from "./types";

/**
 * Whether to offer what only the secretary and the group's coordination do with families and documents: types, texts and
 * invitations. The contract does not say it of the documents, but it gives the «families» destination to exactly
 * whoever may (docs/decisiones-abiertas.md, S370). It only decides what is shown: the server decides again.
 */
export const managesFamilies = ({ destinations }: Pick<Workspace, "destinations">) => destinations.includes("families");

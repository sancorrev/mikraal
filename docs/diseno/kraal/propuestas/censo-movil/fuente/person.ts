import type { StatusKind } from "@/components/StatusChip";
import { appAccess, type AppAccess } from "@/lib/roster/app-access";
import type { RosterMember } from "@/lib/roster/types";

/** What both proposals say of somebody. The texts that are not in the catalogue yet are here. */

export const fullName = ({ name, surnames }: { name: string; surnames: string }) => `${name} ${surnames}`;
export const guardiansOf = ({ guardians }: RosterMember) => guardians.map(fullName).join(", ") || "No consta nadie";
export const sectionOf = ({ section }: RosterMember) => section?.name ?? "Sin sección";

export interface Fact {
  kind: StatusKind;
  label: string;
}

/** Without a number the server has not said how they are, and neither does this. */
export function documentsOf({ pendingDocuments: count }: RosterMember): Fact | undefined {
  if (count === undefined) return undefined;
  if (count === 0) return { kind: "done", label: "Al día" };
  return { kind: "action", label: count === 1 ? "Falta 1" : `Faltan ${count}` };
}

const APP: Readonly<Record<AppAccess, Fact>> = {
  all: { kind: "done", label: "Con cuenta" },
  some: { kind: "neutral", label: "Con cuenta, no todos" },
  invited: { kind: "neutral", label: "Invitación enviada" },
  none: { kind: "action", label: "Sin cuenta" },
};
export const appOf = (member: RosterMember): Fact => APP[appAccess(member)];

/** In a list, with no headers, each one is said whole, and only what asks for something. The rest is in the record. */
export function toSay(member: RosterMember, isAsked: boolean): Fact[] {
  const { pendingDocuments: count } = member;
  const documents: Fact[] = count ? [{ kind: "action", label: count === 1 ? "Falta 1 documento" : `Faltan ${count} documentos` }] : [];
  const app: Fact[] = appAccess(member) === "none" ? [{ kind: "action", label: "Sin cuenta en la app" }] : [];
  const all = [...documents, ...(isAsked ? [{ kind: "neutral", label: "Recién pedido" } as const] : []), ...app];
  return all.length === 0 && count === 0 ? [{ kind: "done", label: "Al día" }] : all;
}

/** Only for the sheet of states: as if it were being pressed, or reached with the keyboard. */
export type Look = "rest" | "pressed" | "focus";

export interface PersonProps {
  member: RosterMember;
  href: string;
  isSelected: boolean;
  isAsked: boolean;
  /** Without it, this person cannot ask for documents. */
  onToggle?: () => void;
  look?: Look;
}

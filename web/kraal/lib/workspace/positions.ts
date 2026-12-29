import type { Reviewer } from "../document-types/types";
import type { Role } from "./types";

/**
 * Whether somebody holds a position over a section, or the group's coordination, which reaches what any other does. The
 * contract does not say what can be done with each person, so it is put together from the positions the server gives.
 * It only decides what is offered: the server decides again.
 */
export const holds = (roles: readonly Role[], position: Reviewer, sectionId: string | undefined): boolean =>
  roles.some(
    ({ role, section }) =>
      role === "group_coordinator" ||
      (role === position && (position !== "section_coordinator" || (section !== undefined && section.id === sectionId))),
  );

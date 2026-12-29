import type { ChildRecord, Right } from "../children/types";

/** The account's own record, in the place of a child's id: in the addresses of the app and when asking for documents. */
export const ME = "yo";

/** As Authorization in contracts/generated/family.yaml: somebody who can act on behalf of the account's own record. */
export interface Authorization {
  personId: string;
  name: string;
  surnames: string;
  relationship?: string;
  rights: Right[];
  /** When the person confirmed or changed it. Without it, it is what there was before they had an account. */
  confirmedAt?: string;
}

/** As MyRecord: the record of an adult member who manages it themselves (package 03). */
export interface MyRecord extends Pick<ChildRecord, "id" | "name" | "surnames" | "section" | "birthDate" | "inGroupSince" | "address" | "phone" | "school" | "pendingDataFields" | "version"> {
  authorizations: Authorization[];
}

/** Errors are `ApiError`: offline, server, unavailable, not-found. */
export interface OwnRecord {
  /** Nothing if the account has no record of its own in the active group. */
  view(): Promise<MyRecord | undefined>;
  /** What somebody can do from now on, exactly. Confirming without changes is also this. Repeating it changes nothing. */
  authorize(personId: string, rights: readonly Right[]): Promise<MyRecord>;
}

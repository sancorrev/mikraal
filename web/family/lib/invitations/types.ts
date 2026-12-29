/** As PendingInvitation in contracts/generated/family.yaml. Of the children, only name and surnames. */
export interface PendingInvitation {
  id: string;
  groupId: string;
  groupName: string;
  /** Guardian of some members, or holder of their own record. */
  type: "guardian" | "holder";
  people: { personId: string; name: string; surnames: string }[];
  /** A moment, despite its name in the contract. */
  expiresIn: string;
}

/** As AcceptedInvitation. */
export interface AcceptedInvitation {
  groupId: string;
  type: PendingInvitation["type"];
}

/**
 * Errors are `ApiError`: offline, server and, answering one, not-found, invitation-for-another-email, invitation-used,
 * invitation-expired, invitation-cancelled, not-yet-adult, conflict.
 */
export interface Invitations {
  /** Those waiting for the account's verified email. */
  pending(): Promise<PendingInvitation[]>;
  accept(invitationId: string): Promise<AcceptedInvitation>;
  /** They are not the account's children, or it is not them: the group is told and the invitation stops working. */
  reject(invitationId: string): Promise<void>;
}

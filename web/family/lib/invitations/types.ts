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

export interface Invitations {
  /** Those waiting for the account's verified email. */
  pending(): Promise<PendingInvitation[]>;
}

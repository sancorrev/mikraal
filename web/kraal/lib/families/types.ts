import type { Schemas } from "../api/client";

export type Invitation = Schemas["KraalInvitation"];
/** `id` is made here, once for each person and address: sent again, it is the same invitation. */
export type NewInvitation = Schemas["InvitationBatch"]["invitations"][number];

/** Whom the kraal lets into the app. An invitation gives access to a child's record: the server decides who sends them. */
export interface InvitationDesk {
  /** All of them or none. Inviting somebody again cancels the invitation they had. */
  invite(invitations: NewInvitation[]): Promise<Invitation[]>;
  /** The link stops working at once. */
  cancel(id: string): Promise<unknown>;
}

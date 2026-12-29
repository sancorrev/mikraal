import { commonApi } from "../common-api";
import type { AcceptedInvitation, Invitations, PendingInvitation } from "./types";

/** listMyInvitations, acceptInvitation and rejectInvitation, as in the contract. */
export const invitationsApi: Invitations = {
  pending: () => commonApi<{ invitations: PendingInvitation[] }>("GET", "/v1/invitations").then((r) => r.invitations),
  accept: (invitationId) => commonApi<AcceptedInvitation>("POST", "/v1/invitations/accept", { invitationId }),
  reject: (invitationId) => commonApi<void>("POST", "/v1/invitations/reject", { invitationId }),
};

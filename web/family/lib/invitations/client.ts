import { commonApi } from "../common-api";
import type { Invitations, PendingInvitation } from "./types";

/** listMyInvitations, as in the contract. */
export const invitationsApi: Invitations = {
  pending: () => commonApi<{ invitations: PendingInvitation[] }>("GET", "/v1/invitations").then((r) => r.invitations),
};

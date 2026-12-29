import { body, type KraalApi } from "../api/client";
import type { InvitationDesk } from "./types";

export function apiInvitations(api: KraalApi): InvitationDesk {
  return {
    invite: async (invitations) => (await body(api.POST("/v1/kraal/invitations", { body: { invitations } }))).invitations,
    cancel: (id) => body(api.DELETE("/v1/kraal/invitations/{id}", { params: { path: { id } } })),
  };
}

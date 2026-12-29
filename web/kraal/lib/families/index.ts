import { api } from "../api";
import { apiInvitations } from "./api-source";
import type { InvitationDesk } from "./types";

export const invitations: InvitationDesk = apiInvitations(api);

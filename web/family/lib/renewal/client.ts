import { familyApi } from "../family-api";
import type { FamilyRenewal, RenewalMember, Renewals } from "./types";

const memberPath = (id: string) => `/v1/family/renewal/members/${encodeURIComponent(id)}`;

/** viewMyRenewal, saveRenewalStep and completeRenewal, as in the contract. */
export const renewalApi: Renewals = {
  mine: async (language) => (await familyApi<{ renewal?: FamilyRenewal }>("GET", "/v1/family/renewal", undefined, { "Accept-Language": language })).renewal ?? undefined,
  save: (id, version, answer) => familyApi<RenewalMember>("PUT", memberPath(id), { version, ...answer }),
  complete: (id) => familyApi<RenewalMember>("POST", `${memberPath(id)}/complete`),
};

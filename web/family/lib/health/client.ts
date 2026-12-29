import { familyApi } from "../family-api";
import { ME } from "../me/types";
import type { Health, HealthAccess, HealthChange, HealthRecord } from "./types";

const healthOf = (whose: string) => (whose === ME ? "/v1/family/me/health" : `/v1/family/children/${encodeURIComponent(whose)}/health`);

/**
 * getChildHealth, listChildHealthAccesses, submitChildHealthChange and the same for one's own record, as in the contract.
 */
export const healthApi: Health = {
  // The language is that of the declaration that is signed.
  record: (whose, language) => familyApi<HealthRecord>("GET", healthOf(whose), undefined, { "Accept-Language": language }),
  accesses: async (whose) => (await familyApi<{ accesses: HealthAccess[] }>("GET", `${healthOf(whose)}/accesses`)).accesses,
  send: (whose, change) => familyApi<HealthChange>("POST", `${healthOf(whose)}/change-requests`, change),
};

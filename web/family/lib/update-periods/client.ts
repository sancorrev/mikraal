import { familyApi } from "../family-api";
import type { UpdatePeriod, UpdatePeriods } from "./types";

/** listMyUpdatePeriods and confirmUpdatePeriod, as in the contract. */
export const updatePeriodsApi: UpdatePeriods = {
  open: async (id) => (await familyApi<{ updatePeriods: UpdatePeriod[] }>("GET", "/v1/family/update-periods")).updatePeriods.find((p) => p.id === id),
  confirm: (id, confirmation) => familyApi<UpdatePeriod>("POST", `/v1/family/update-periods/${encodeURIComponent(id)}/confirm`, confirmation),
};

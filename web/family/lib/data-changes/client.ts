import { familyApi } from "../family-api";
import { ME } from "../me/types";
import type { DataChange, DataChanges, DataChangesApi } from "./types";

const requests = (whose: string) => (whose === ME ? "/v1/family/me/data-change-requests" : `/v1/family/children/${encodeURIComponent(whose)}/data-change-requests`);

/** listChildDataChanges, submitChildDataChange and the same for one's own record, as in the contract. */
export const dataChangesApi: DataChangesApi = {
  of: (whose) => familyApi<DataChanges>("GET", requests(whose)),
  send: (whose, change) => familyApi<DataChange>("POST", requests(whose), change),
};

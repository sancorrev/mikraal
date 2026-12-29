import { familyApi } from "../family-api";
import { ApiError } from "../http";
import type { MyRecord, OwnRecord } from "./types";

/** viewMyRecord and changeAuthorization, as in the contract. */
export const ownRecordApi: OwnRecord = {
  view: () =>
    familyApi<MyRecord>("GET", "/v1/family/me/record").catch((e: unknown) => {
      if (e instanceof ApiError && e.code === "not-a-holder") return undefined;
      throw e;
    }),
  authorize: (personId, rights) => familyApi<MyRecord>("PUT", `/v1/family/me/authorizations/${encodeURIComponent(personId)}`, { rights }),
};

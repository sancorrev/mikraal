import { familyApi } from "../family-api";
import type { FamilyHome, Home } from "./types";

/** viewFamilyHome, as in the contract. */
export const homeApi: Home = {
  view: (memberId) => familyApi<FamilyHome>("GET", `/v1/family/home${memberId ? `?${new URLSearchParams({ memberId })}` : ""}`),
};

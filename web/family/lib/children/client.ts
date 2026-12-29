import { familyApi } from "../family-api";
import type { ChildRecord, Children, MyChildren } from "./types";

/** listMyChildren and viewChildRecord, as in the contract. */
export const childrenApi: Children = {
  list: () => familyApi<MyChildren>("GET", "/v1/family/children"),
  record: (id) => familyApi<ChildRecord>("GET", `/v1/family/children/${encodeURIComponent(id)}`),
};

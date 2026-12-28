import { familyApi } from "../family-api";
import type { Child, ChildRecord, Children } from "./types";

/** listMyChildren and viewChildRecord, as in the contract. */
export const childrenApi: Children = {
  list: () => familyApi<{ children: Child[] }>("GET", "/v1/family/children").then((r) => r.children),
  record: (id) => familyApi<ChildRecord>("GET", `/v1/family/children/${encodeURIComponent(id)}`),
};

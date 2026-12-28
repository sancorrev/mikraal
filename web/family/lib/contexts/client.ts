import { commonApi } from "../common-api";
import type { Contexts, MyContexts } from "./types";

/** viewMyContexts and setActiveGroup, as in the contract. */
export const contextsApi: Contexts = {
  mine: () => commonApi<MyContexts>("GET", "/v1/accounts/me/contexts"),
  activate: (groupId) => commonApi<MyContexts>("PUT", "/v1/session/context", { groupId }),
};

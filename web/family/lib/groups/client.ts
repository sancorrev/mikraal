import { familyApi } from "../family-api";
import type { Groups, GroupsFound, GroupPublicProfile } from "./types";

/** The contract has these operations: the real client, or the fake one in local builds. */
export const groupsApi: Groups = {
  search: (text, page = 1) =>
    familyApi<GroupsFound>("GET", `/v1/family/groups?${new URLSearchParams({ text, page: String(page) })}`),
  profile: (id) => familyApi<GroupPublicProfile>("GET", `/v1/family/groups/${encodeURIComponent(id)}/public`),
  openLink: (code) => familyApi<GroupPublicProfile>("GET", `/v1/family/links/${encodeURIComponent(code)}`),
};

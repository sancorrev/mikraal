import { FAKE_DATA } from "../config";
import { fakeRequest } from "../fake/client";
import { request } from "../http";
import type { Groups, GroupsFound, GroupPublicProfile } from "./types";

/**
 * `Mikraal-App` is required on every /v1/family call. The contract only accepts `android/…` and `ios/…`;
 * the PWA says `web/…` and the backend will refuse it until the contract admits it (see docs/progreso-app.md).
 */
const APP = { "Mikraal-App": `web/${process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0"}` };

type Call = <T>(method: "GET", path: string) => Promise<T>;

function groups(call: Call): Groups {
  return {
    search: (text, page = 1) =>
      call<GroupsFound>("GET", `/v1/family/groups?${new URLSearchParams({ text, page: String(page) })}`),
    profile: (id) => call<GroupPublicProfile>("GET", `/v1/family/groups/${encodeURIComponent(id)}/public`),
  };
}

const real: Call = (method, path) => request(method, path, undefined, APP);
const fake: Call = (method, path) => fakeRequest(method, path);

/** The contract has these operations: the real client, or the fake one in local builds. */
export const groupsApi: Groups = groups(FAKE_DATA ? fake : real);

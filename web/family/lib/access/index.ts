import { FAKE_DATA } from "../config";
import { clearDrafts } from "../enrollment/local-draft";
import { fakeAccess } from "./fake";
import { unavailableAccess } from "./unavailable";
import type { Access } from "./types";

export type * from "./types";

const adapter: Access = FAKE_DATA ? fakeAccess : unavailableAccess;

/**
 * The account adapter chosen by configuration. With real data the fake one is not in the bundle.
 * Closing the session also erases the drafts kept on this device, whatever the server answers.
 */
export const access: Access = {
  ...adapter,
  signOut: async () => {
    await clearDrafts();
    await adapter.signOut();
  },
};

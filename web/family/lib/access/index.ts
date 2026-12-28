import { FAKE_DATA } from "../config";
import { clearDrafts } from "../enrollment/local-draft";
import { apiAccess, apiProvider } from "./api";
import { fakeAccess, fakePages } from "./fake";
import type { Access } from "./types";

export type * from "./types";

const adapter: Access = FAKE_DATA ? fakeAccess : apiAccess;

const erasingDrafts = (close: () => Promise<void>) => async () => {
  await clearDrafts();
  await close();
};

/**
 * The account adapter chosen by configuration. With real data the fake one is not in the bundle.
 * Closing the session also erases the drafts kept on this device, whatever the server answers.
 */
export const access: Access = {
  ...adapter,
  signOut: erasingDrafts(adapter.signOut),
  signOutEverywhere: erasingDrafts(adapter.signOutEverywhere),
};

/** Real data: people sign in at the provider's pages. */
export const provider = apiProvider;
/** Fake data: the app's own pages. */
export const ownPages = fakePages;

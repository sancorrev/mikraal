import { FAKE_DATA } from "../config";
import { clearDrafts } from "../enrollment/local-draft";
import { fakeRequest } from "../fake/client";
import { request } from "../http";
import { apiAccess, providerThrough } from "./api";
import { fakeAccess } from "./fake";
import type { Access } from "./types";

export type * from "./types";

const adapter: Access = FAKE_DATA ? fakeAccess : apiAccess;

const erasingDrafts = (close: () => Promise<void>) => async () => {
  await clearDrafts();
  await close();
};

/**
 * The account adapter chosen by configuration.
 * Closing the session also erases the drafts kept on this device, whatever the server answers.
 */
export const access: Access = {
  ...adapter,
  signOut: erasingDrafts(adapter.signOut),
  signOutEverywhere: erasingDrafts(adapter.signOutEverywhere),
};

/** People sign in at the provider's pages. */
export const provider = providerThrough(FAKE_DATA ? fakeRequest : request);

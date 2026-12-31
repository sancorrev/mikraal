import { FAKE_DATA } from "../config";
import { clearDrafts } from "../enrollment/local-draft";
import { fakeRequest } from "../fake/client";
import { request } from "../http";
import { phone } from "../notifications";
import { apiAccess, providerThrough } from "./api";
import { fakeAccess } from "./fake";
import type { Access } from "./types";

export type * from "./types";

const adapter: Access = FAKE_DATA ? fakeAccess : apiAccess;

const leaving = (close: () => Promise<void>) => async () => {
  await clearDrafts();
  await phone.leave();
  await close();
  await phone.forget();
};

/**
 * The account adapter chosen by configuration.
 * Closing the session also erases the drafts kept on this device, whatever the server answers, and this phone stops
 * getting the account's notifications.
 */
export const access: Access = {
  ...adapter,
  signOut: leaving(adapter.signOut),
  signOutEverywhere: leaving(adapter.signOutEverywhere),
  /** The server may still say no, so nothing is erased here until the account no longer exists. It forgets the phone itself. */
  async deleteAccount() {
    await adapter.deleteAccount();
    // It is already done: what fails here must not say otherwise.
    await Promise.allSettled([clearDrafts(), phone.forget()]);
  },
};

/** People sign in at the provider's pages. */
export const provider = providerThrough(FAKE_DATA ? fakeRequest : request);

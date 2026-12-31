import { fakeRequest } from "../fake/client";
import type { Access, AccessState, CurrentTerms } from "./types";

/** Fake account adapter. The people sign in at a fake provider, /simulador/proveedor, which asks for no password. */
export const fakeAccess: Access = {
  state: () => fakeRequest<AccessState>("GET", "/v1/access/state"),
  terms: () => fakeRequest<CurrentTerms>("GET", "/v1/terms/current"),
  async saveDetails(details, acceptance) {
    if (acceptance) await fakeRequest("POST", "/v1/access/account", { ...acceptance, language: details.language });
    return fakeRequest<AccessState>("PATCH", "/v1/access/me", details);
  },
  signOut: () => fakeRequest<void>("POST", "/v1/access/sign-out"),
  // Each browser has its own invented server memory: there is no other session to close.
  signOutEverywhere: () => fakeRequest<void>("POST", "/v1/access/sign-out"),
  deleteAccount: () => fakeRequest<void>("POST", "/v1/accounts/me/deletion"),
};

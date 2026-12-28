import { fakeRequest } from "../fake/client";
import type { Access, AccessState, CurrentTerms, OwnPages } from "./types";

/**
 * Fake account adapter. Passwords never leave the browser: they are not sent, kept or logged.
 * The fake server therefore lets in any password for an address it knows.
 */
export const fakeAccess: Access = {
  state: () => fakeRequest<AccessState>("GET", "/v1/access/state"),
  terms: () => fakeRequest<CurrentTerms>("GET", "/v1/terms/current"),
  saveDetails: (details) => fakeRequest<AccessState>("PATCH", "/v1/access/me", details),
  signOut: () => fakeRequest<void>("POST", "/v1/access/sign-out"),
  // Each browser has its own invented server memory: there is no other session to close.
  signOutEverywhere: () => fakeRequest<void>("POST", "/v1/access/sign-out"),
};

export const fakePages: OwnPages = {
  signIn: (email) => fakeRequest<AccessState>("POST", "/v1/access/sign-in", { email }),
  signUp: ({ email, adult, termsVersion, language }) =>
    fakeRequest<AccessState>("POST", "/v1/access/sign-up", { email, adult, termsVersion, language }),
  verifyEmail: (code) => fakeRequest<AccessState>("POST", "/v1/access/verify", { code }),
  resendCode: () => fakeRequest<AccessState>("POST", "/v1/access/resend"),
};

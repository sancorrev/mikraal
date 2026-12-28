import type { Locale } from "@mikraal/common/i18n";

/**
 * Where the person is in signing up and signing in. The server decides it; the app only follows it,
 * so closing the app during verification resumes at the same step (package 02).
 */
export type AccessStage = "anonymous" | "verifying" | "details" | "signed-in";

export interface AccessState {
  stage: AccessStage;
  /** The address being verified or the account's. */
  email?: string;
  /** When another code can be asked for (ISO 8601). */
  resendAvailableAt?: string;
  account?: { name?: string; surnames?: string; phone?: string; language: Locale };
}

export interface CurrentTerms {
  version: string;
  draft: boolean;
  termsUrl: string;
  privacyUrl: string;
}

export interface SignUp {
  email: string;
  password: string;
  adult: boolean;
  termsVersion: string;
  language: Locale;
}

export interface Details {
  name: string;
  surnames: string;
  phone?: string;
  language: Locale;
}

/**
 * Creating an account, signing in and verifying the email. Decision D8: with the real
 * provider these are its own pages and no password reaches the app; until then only the fake adapter works. Errors are `ApiError` with these codes:
 * offline, server, unavailable, invalid-credentials, invalid-code, too-many-attempts, too-soon, invalid-data.
 * Sign-in and sign-up never say whether an address has an account.
 */
export interface Access {
  state(): Promise<AccessState>;
  terms(): Promise<CurrentTerms>;
  signIn(email: string, password: string): Promise<AccessState>;
  signUp(input: SignUp): Promise<AccessState>;
  verifyEmail(code: string): Promise<AccessState>;
  resendCode(): Promise<AccessState>;
  saveDetails(details: Details): Promise<AccessState>;
  signOut(): Promise<void>;
}

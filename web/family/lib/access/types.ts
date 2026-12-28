import type { Locale } from "@mikraal/common/i18n";

/**
 * Where the person is in signing up and signing in. The server decides it; the app only follows it,
 * so closing the app halfway resumes at the same step (package 02).
 * `signup`: the email is verified at the provider and the mikraal account is still to be created.
 */
export type AccessStage = "anonymous" | "verifying" | "signup" | "details" | "signed-in";

export interface AccessState {
  stage: AccessStage;
  /** The address being verified or the account's. */
  email?: string;
  /** When another code can be asked for (ISO 8601). Only with the app's own pages. */
  resendAvailableAt?: string;
  account?: { id: string; name?: string; surnames?: string; phone?: string; language: Locale };
  /** There was a session and it is over: it expired or was closed from another device. Told once. */
  ended?: boolean;
  /** Page of the app the person was going to before signing in. Told once, already signed in. */
  returnTo?: string;
}

export interface CurrentTerms {
  version: string;
  draft: boolean;
  termsUrl: string;
  privacyUrl: string;
}

export interface Details {
  name: string;
  surnames: string;
  phone?: string;
  language: Locale;
}

/** What has to be confirmed to create the account, when 05 is where it is created. */
export interface Acceptance {
  adult: boolean;
  termsVersion: string;
}

/**
 * The session and the account's details, the same however the person signs in. Errors are `ApiError` with these codes:
 * offline, server, unavailable, invalid-data, terms-outdated, session-closed.
 */
export interface Access {
  state(): Promise<AccessState>;
  terms(): Promise<CurrentTerms>;
  /** With `acceptance`, it creates the account first. */
  saveDetails(details: Details, acceptance?: Acceptance): Promise<AccessState>;
  /** This device's session. */
  signOut(): Promise<void>;
  /** Every session of the account, this one too. */
  signOutEverywhere(): Promise<void>;
}

/** Signing in and up at the identity provider's own pages (D8): the browser leaves the app and comes back to `/entrando`. */
export interface Provider {
  start(intent: "sign-in" | "sign-up", returnTo?: string): Promise<void>;
}

export interface SignUp extends Acceptance {
  email: string;
  password: string;
  language: Locale;
}

/**
 * The app's own pages 02 to 04. Only with the fake data: they are the reference of the provider's look and leave the app
 * with it. More codes: invalid-credentials, invalid-code, too-many-attempts, too-soon. Never says whether an address has
 * an account.
 */
export interface OwnPages {
  signIn(email: string, password: string): Promise<AccessState>;
  signUp(input: SignUp): Promise<AccessState>;
  verifyEmail(code: string): Promise<AccessState>;
  resendCode(): Promise<AccessState>;
}

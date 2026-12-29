import type { Locale } from "@mikraal/common/i18n";

/** As Account in contracts/generated/family.yaml, without what the app does not use. */
export interface Account {
  id: string;
  email: string;
  name?: string;
  surnames?: string;
  phone?: string;
  language: Locale;
}

/** Only what changes. The phone can be changed, not taken away: the contract has no way to say so. */
export type AccountChange = Partial<Pick<Account, "name" | "surnames" | "phone" | "language">>;

/** The details of an account already signed up. Errors are `ApiError`: offline, server, invalid-data. */
export interface MyAccount {
  change(change: AccountChange): Promise<Account>;
}

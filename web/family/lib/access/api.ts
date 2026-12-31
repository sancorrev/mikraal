import { request } from "../http";
import { orSignIn } from "../session-over";
import { uuidv7 } from "../uuid";
import type { Access, AccessState, CurrentTerms, Provider } from "./types";

/** As SessionState in contracts/generated/family.yaml. */
interface SessionState extends Omit<AccessState, "email" | "account"> {
  account?: NonNullable<AccessState["account"]> & { email: string };
}

/** The real session: a cookie JavaScript cannot see, that the server turns into the account's token. */
async function state(): Promise<AccessState> {
  const s = await request<SessionState>("GET", "/v1/session");
  return { ...s, email: s.account?.email };
}

export const apiAccess: Access = {
  state,
  terms: () => request<CurrentTerms>("GET", "/v1/terms/current"),
  saveDetails: (details, acceptance) =>
    orSignIn(async () => {
      // Repeating it returns the same account, so trying again after a failure halfway is safe.
      if (acceptance) await request("POST", "/v1/accounts", { id: uuidv7(), ...acceptance, language: details.language });
      await request("PATCH", "/v1/accounts/me", details);
      return state();
    }),
  signOut: () => request<void>("DELETE", "/v1/session"),
  signOutEverywhere: () => orSignIn(() => request<void>("DELETE", "/v1/accounts/me/sessions")),
  deleteAccount: () => orSignIn(() => request<void>("POST", "/v1/accounts/me/deletion")),
};

type ProviderCall = <T>(method: "POST", path: string, body: unknown, headers: Record<string, string>) => Promise<T>;

/** The way to the provider: the backend's or, with the fake data, the fake server's. */
export const providerThrough = (call: ProviderCall): Provider => ({
  async start(intent, returnTo) {
    const { authorizationUrl } = await call<{ authorizationUrl: string }>("POST", "/v1/session/sign-in", { intent, returnTo }, {
      // The provider's pages open in the app's language.
      "Accept-Language": document.documentElement.dataset.locale ?? "es-ES",
    });
    location.assign(authorizationUrl);
  },
});

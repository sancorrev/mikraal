import { body, type KraalApi } from "../api/client";
import type { Access } from "./types";

/** The session, from the API. `go` is how the browser leaves for the provider. */
export function apiAccess(api: KraalApi, go: (address: string) => void): Access {
  return {
    async state(signal) {
      const { stage, ended, returnTo } = await body(api.GET("/v1/session", { signal }));
      return { isOpen: stage !== "anonymous", hasEnded: ended ?? false, returnTo };
    },
    async signIn(returnTo) {
      const { authorizationUrl } = await body(
        api.POST("/v1/session/sign-in", {
          body: { intent: "sign-in", returnTo },
          // The provider's pages open in the language of this one.
          headers: { "Accept-Language": document.documentElement.lang },
        }),
      );
      go(authorizationUrl);
    },
    async signOut() {
      await api.DELETE("/v1/session");
    },
    async signOutEverywhere() {
      await api.DELETE("/v1/accounts/me/sessions");
    },
    async chooseGroup(groupId) {
      await api.PUT("/v1/session/context", { body: { groupId } });
    },
  };
}

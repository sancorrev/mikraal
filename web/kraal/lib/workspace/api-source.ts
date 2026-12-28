import { body, type KraalApi } from "../api/client";
import type { WorkspaceSource } from "./types";

/** The frame's data from the real API. */
export function apiWorkspaceSource(api: KraalApi): WorkspaceSource {
  return {
    async workspace(signal) {
      const [{ group, round, roles, destinations }, account] = await Promise.all([
        body(api.GET("/v1/kraal/workspace", { signal })),
        body(api.GET("/v1/accounts/me", { signal })),
      ]);
      return {
        group: { name: group.name, round: round?.name },
        person: { name: [account.name, account.surnames].filter(Boolean).join(" ") || account.email, roles },
        destinations,
      };
    },
    summary: (signal) => body(api.GET("/v1/kraal/summary", { signal })),
  };
}

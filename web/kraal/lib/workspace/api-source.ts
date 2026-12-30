import { body, type KraalApi, type Schemas } from "../api/client";
import { asApiError } from "../api/errors";
import type { Entry, GroupChoice, Workspace, WorkspaceSource } from "./types";

/** The frame's data from the real API. */
export function apiWorkspaceSource(api: KraalApi): WorkspaceSource {
  /** Without a mikraal account there are no contexts at all: somebody who left the sign-up half-way. */
  const contextsOf = (signal: AbortSignal): Promise<Schemas["Contexts"] | undefined> =>
    body(api.GET("/v1/accounts/me/contexts", { signal })).catch((error: unknown) => {
      if (asApiError(error).code === "signup-pending") return undefined;
      throw error;
    });

  async function workspace(groups: readonly GroupChoice[], signal: AbortSignal): Promise<Workspace> {
    const [{ group, round, roles, destinations }, account] = await Promise.all([
      body(api.GET("/v1/kraal/workspace", { signal })),
      body(api.GET("/v1/accounts/me", { signal })),
    ]);
    return {
      group: { ...group, round: round?.name },
      person: {
        accountId: account.id,
        name: [account.name, account.surnames].filter(Boolean).join(" ") || account.email,
        givenName: account.name,
        roles,
      },
      destinations,
      groups,
    };
  }

  return {
    async enter(signal): Promise<Entry> {
      const contexts = await contextsOf(signal);
      const groups = (contexts?.contexts ?? [])
        .filter((context) => context.kraal)
        .map(({ groupId, groupName }) => ({ id: groupId, name: groupName }));
      const [first, ...others] = groups;
      if (!contexts || !first) return { kind: "not-kraal" };
      if (!contexts.secondFactorActive) return { kind: "second-factor" };
      if (!groups.some(({ id }) => id === contexts.activeGroupId)) {
        if (others.length > 0) return { kind: "choose-group", groups };
        await api.PUT("/v1/session/context", { body: { groupId: first.id }, signal });
      }
      return { kind: "working", workspace: await workspace(groups, signal) };
    },
    summary: (signal) => body(api.GET("/v1/kraal/summary", { signal })),
  };
}

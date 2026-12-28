import { body, type KraalApi, type Schemas } from "../api/client";
import { ApiError } from "../api/errors";
import type { WorkspaceSource } from "./types";

/** The kraal group this session works in. Without one, the same codes the server uses for it. */
function activeGroup({ contexts, activeGroupId }: Schemas["Contexts"]): Schemas["GroupContext"] {
  const inKraal = contexts.filter((c) => c.kraal);
  if (inKraal.length === 0) throw new ApiError("not-linked-to-group", 403);
  const active = inKraal.find((c) => c.groupId === activeGroupId);
  if (!active) throw new ApiError("no-active-group", 409);
  return active;
}

/**
 * The frame's data from the real API.
 *
 * The contract does not say yet the open round to everyone (`listRounds` is only for the group coordination), nor the
 * person's role, nor the destinations they may open. They are left out instead of guessed: see S200 in
 * docs/decisiones-abiertas.md. When the operation exists, this is the only file that changes.
 */
export function apiWorkspaceSource(api: KraalApi): WorkspaceSource {
  return {
    async workspace(signal) {
      const [contexts, account] = await Promise.all([
        body(api.GET("/v1/accounts/me/contexts", { signal })),
        body(api.GET("/v1/accounts/me", { signal })),
      ]);
      return {
        group: { name: activeGroup(contexts).groupName },
        person: { name: [account.name, account.surnames].filter(Boolean).join(" ") || account.email },
        destinations: [],
      };
    },
    summary: (signal) => body(api.GET("/v1/kraal/summary", { signal })),
  };
}

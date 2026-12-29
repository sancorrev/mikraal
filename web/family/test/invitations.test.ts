import { describe, expect, it, vi } from "vitest";
import type { Contexts, MyContexts } from "@/lib/contexts/types";
import { ApiError } from "@/lib/http";
import { findInvitation } from "@/lib/invitations/find";
import { join } from "@/lib/invitations/join";
import type { PendingInvitation } from "@/lib/invitations/types";

const invitation = { id: "i1", groupId: "g1", type: "guardian" } as PendingInvitation;
const refuse = (code: string, status = 409) => vi.fn(() => Promise.reject(new ApiError(code, status)));

describe("the invitation of a link (package 03)", () => {
  it("one that is waiting is never answered by looking at it", async () => {
    const accept = vi.fn();
    expect(await findInvitation({ pending: async () => [invitation], accept }, "i1")).toEqual({ invitation });
    expect(accept).not.toHaveBeenCalled();
  });
  it.each([
    ["invitation-expired", 410, "expired"],
    ["invitation-cancelled", 410, "cancelled"],
    ["invitation-used", 409, "used"],
    ["conflict", 409, "used"],
    ["invitation-for-another-email", 403, "other-email"],
    ["not-found", 404, "none"],
    ["invalid-request", 400, "none"],
  ])("%s", async (code, status, refusal) => expect(await findInvitation({ pending: async () => [], accept: refuse(code, status) }, "i2")).toEqual({ refusal }));
  it("a failure is not a reason, and without the list nothing is answered", async () => {
    await expect(findInvitation({ pending: async () => [], accept: refuse("server", 500) }, "i2")).rejects.toThrow();
    const accept = vi.fn();
    await expect(findInvitation({ pending: refuse("offline", 0), accept }, "i1")).rejects.toThrow();
    expect(accept).not.toHaveBeenCalled();
  });
});

describe("joining a group", () => {
  const contexts = (groups: string[]): Contexts => ({
    mine: async () => ({ secondFactorActive: false, contexts: groups.map((groupId) => ({ groupId, groupName: groupId, family: true, kraal: false })) }) as MyContexts,
    activate: vi.fn(() => Promise.reject(new ApiError("server", 500))),
  });
  it("counts even if the group could not be opened", async () => {
    await expect(join({ accept: async () => ({ groupId: "g1", type: "guardian" }) }, contexts([]), invitation, false)).resolves.toBeUndefined();
  });
  it("one already used is only a success when repeating a try without an answer, and being in the group", async () => {
    const used = { accept: refuse("invitation-used") };
    await expect(join(used, contexts(["g1"]), invitation, true)).resolves.toBeUndefined();
    await expect(join(used, contexts(["g1"]), invitation, false)).rejects.toThrow();
    await expect(join(used, contexts([]), invitation, true)).rejects.toThrow();
  });
});

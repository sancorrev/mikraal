import { describe, expect, it, vi } from "vitest";
import { sendChanges, type Target } from "@/lib/data-changes/send";
import type { DataChange, DataChanges, NewDataChange } from "@/lib/data-changes/types";
import { ApiError } from "@/lib/http";
import { SendId } from "@/lib/send-id";

const submitted = (request: NewDataChange): DataChange => ({ ...request, status: "submitted", decisions: [], submittedAt: "2026-11-05T12:00:00Z", submittedBy: { name: "Carla", isMe: true } });

/** A server with a record for each person, that refuses or loses what it is told to. */
function setup(...places: string[]) {
  const records: Record<string, DataChanges> = Object.fromEntries(places.map((p) => [p, { changeRequests: [], current: { name: p, phone: "600 000 001" }, schoolAsked: false }]));
  const targets = places.map((p): Target => ({ place: p, name: p, changes: records[p]!, written: { name: p, phone: "600 000 009" } }));
  const problems = new Map<string, ApiError>();
  const api = {
    of: vi.fn(async (p: string) => records[p]!),
    send: vi.fn(async (p: string, request: NewDataChange) => {
      const problem = problems.get(p);
      if (problem) throw problem;
      records[p] = { ...records[p]!, changeRequests: [submitted(request)] };
      return submitted(request);
    }),
  };
  const ids: Record<string, SendId> = {};
  return { records, problems, api, sentTo: () => api.send.mock.calls.map(([p]) => p), run: () => sendChanges(targets, api, (p) => (ids[p] ??= new SendId())) };
}

/** By name, as the person is told. */
const arrived = (...names: string[]) => names.map((n) => expect.objectContaining({ place: n, name: n }));

describe("sending the changes of several people", () => {
  it.each([
    [403, "missing-right", "not-able"],
    [404, "not-found", "not-able"],
    [400, "invalid-request", "wrong"],
  ])("a refusal %i of the second says that the first arrived, and only the second goes again", async (status, code, why) => {
    const t = setup("Nora", "Mario");
    t.problems.set("Mario", new ApiError(code, status));
    expect(await t.run()).toEqual({ kind: "failed", why, arrived: arrived("Nora"), left: ["Mario"] });
    t.problems.clear();
    expect(await t.run()).toEqual({ kind: "sent", arrived: arrived("Nora", "Mario") });
    expect(t.sentTo()).toEqual(["Nora", "Mario", "Mario"]);
  });

  it("says which request carries each one", async () => {
    const t = setup("Nora", "Mario");
    const outcome = await t.run();
    expect(outcome).toEqual({ kind: "sent", arrived: ["Nora", "Mario"].map((p) => ({ place: p, name: p, requestId: t.records[p]!.changeRequests[0]!.id })) });
  });

  it("a refusal does not hold back those who come after", async () => {
    const t = setup("Nora", "Mario", "Leo");
    t.problems.set("Mario", new ApiError("missing-right", 403));
    expect(await t.run()).toEqual({ kind: "failed", why: "not-able", arrived: arrived("Nora", "Leo"), left: ["Mario"] });
  });

  it("without an answer it stops, and says who is left", async () => {
    const t = setup("Nora", "Mario", "Leo");
    t.problems.set("Mario", new ApiError("offline", 0));
    expect(await t.run()).toEqual({ kind: "failed", why: "offline", arrived: arrived("Nora"), left: ["Mario", "Leo"] });
    expect(t.sentTo()).toEqual(["Nora", "Mario"]);
  });

  it("who arrived before is still said to have, when the other can no longer even be read", async () => {
    const t = setup("Nora", "Mario");
    t.problems.set("Mario", new ApiError("internal", 500));
    await t.run();
    t.api.of.mockImplementation(async (p) => {
      if (p === "Mario") throw new ApiError("not-found", 404);
      return t.records[p]!;
    });
    expect(await t.run()).toEqual({ kind: "failed", why: "not-able", arrived: arrived("Nora"), left: ["Mario"] });
  });

  it("what arrived and the group has already answered is not sent again", async () => {
    const t = setup("Nora", "Mario");
    t.problems.set("Mario", new ApiError("internal", 500));
    await t.run();
    const [asked] = t.records.Nora!.changeRequests;
    t.records.Nora = { ...t.records.Nora!, changeRequests: [{ ...asked!, status: "approved", resolvedAt: "2026-11-06T12:00:00Z" }] };
    t.problems.clear();
    expect(await t.run()).toEqual({ kind: "sent", arrived: arrived("Nora", "Mario") });
    expect(t.sentTo()).toEqual(["Nora", "Mario", "Mario"]);
  });

  it("if somebody else changed something meanwhile, nothing is sent", async () => {
    const t = setup("Nora", "Mario");
    t.records.Mario = { ...t.records.Mario!, current: { name: "Mario", phone: "600 000 005" } };
    expect(await t.run()).toMatchObject({ kind: "moved" });
    expect(t.sentTo()).toEqual([]);
  });
});

import { describe, expect, it, vi } from "vitest";
import { createKraalApi, type Schemas } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { createTransport } from "@/lib/api/transport";
import { DESTINATION_IDS, isInside, visibleDestinations } from "@/lib/navigation/destinations";
import { ROUTES } from "@/lib/navigation/routes";
import { bellState } from "@/lib/pending";
import { apiWorkspaceSource } from "@/lib/workspace/api-source";
import { offeredDestinations } from "@/lib/workspace/offers";

const ids = (routes: Parameters<typeof visibleDestinations>[0], allowed: string[]) =>
  visibleDestinations(routes, allowed).map((d) => d.id);

describe("navigation", () => {
  it("shows what the server allows and has a screen, in the order of the guide", () => {
    const routes = { roster: "/censo", applications: "/solicitudes", payments: "/pagos" } as const;
    expect(ids(routes, ["payments", "documents", "applications"])).toEqual(["applications", "payments"]);
  });
  it("shows nothing by default, and ignores destinations it does not know", () => {
    expect(ids({ roster: "/censo" }, [])).toEqual([]);
    expect(ids({ roster: "/censo" }, ["from-a-newer-server"])).toEqual([]);
  });
  it("offers no destination without a screen", () => {
    expect(ids(ROUTES, [...DESTINATION_IDS])).toEqual(Object.keys(ROUTES));
  });
  it("starts at the home for whoever has requests to answer, and at their first destination for the rest", () => {
    const first = (destinations: string[]) => ids(ROUTES, [...offeredDestinations({ destinations })])[0];
    expect(first(["applications", "roster", "documents"])).toBe("home");
    expect(first(["roster", "documents", "communication"])).toBe("roster");
    expect(first([])).toBeUndefined();
  });
  it("knows which destination a page is in", () => {
    expect(isInside("/", "/")).toBe(true);
    expect(isInside("/censo", "/")).toBe(false);
    expect(isInside("/censo/0193", "/censo")).toBe(true);
    expect(isInside("/censos", "/censo")).toBe(false);
  });
});

describe("the bell", () => {
  const area = { key: "documents", count: 2, inbox: { name: "documents", filter: {} } };
  const summary = (areas: Schemas["SummaryArea"][], complete = true) =>
    bellState({ status: "ready", data: { areas, complete, unavailable: [], generatedAt: "2026-11-02T10:00:00Z" } });

  it("adds up the areas", () => {
    expect(summary([area, { ...area, key: "enrollments", count: 3 }])).toEqual({ state: "some", count: 5 });
  });
  it("never says «nothing» if something could not be checked", () => {
    expect(summary([])).toEqual({ state: "none" });
    expect(summary([], false)).toEqual({ state: "unknown" });
    expect(bellState({ status: "failed", problem: new ApiError("offline") })).toEqual({ state: "unknown" });
  });
});

describe("the way into the real API", () => {
  const id = (n: number) => `0193f1a0-0000-7000-8000-00000000000${n}`;
  const group = { id: id(1), name: "Brezo 214", timeZone: "Atlantic/Canary" };
  const account = { id: id(9), email: "marta@example.com", name: "Marta", surnames: "Ibáñez", language: "es-ES", terms: {}, version: 1 };
  const context = (n: number, kraal = true) => ({ groupId: id(n), groupName: `Group ${n}`, family: !kraal, kraal });
  const problem = (status: number, code: string) =>
    Response.json({ status, code }, { status, headers: { "Content-Type": "application/problem+json" } });
  const workspace: Schemas["KraalWorkspace"] = {
    group,
    round: { id: id(2), name: "2026–27" },
    roles: [{ role: "secretary" }, { role: "scouter", section: { id: id(3), name: "Tropa", type: "troop" } }],
    destinations: ["roster", "documents"],
  };

  function enter(contexts: Schemas["Contexts"] | Response, work: Schemas["KraalWorkspace"] = workspace) {
    const asked: string[] = [];
    const send = vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      asked.push(`${request.method} ${path}`);
      if (path.endsWith("/contexts")) return contexts instanceof Response ? contexts : Response.json(contexts);
      if (path.endsWith("/session/context")) return Response.json({ contexts: [], secondFactorActive: true });
      return Response.json(path.endsWith("/workspace") ? work : account);
    });
    const source = apiWorkspaceSource(createKraalApi(createTransport({ send }), "https://kraal.example.com"));
    return { asked, entry: source.enter(new AbortController().signal) };
  }

  it("takes the group, its time zone, the round, the positions and the destinations as the server says them", async () => {
    const { entry } = enter({ activeGroupId: id(1), secondFactorActive: true, contexts: [context(1), context(4, false)] });
    expect(await entry).toEqual({
      kind: "working",
      workspace: {
        group: { ...group, round: "2026–27" },
        person: { accountId: id(9), name: "Marta Ibáñez", givenName: "Marta", roles: workspace.roles },
        destinations: ["roster", "documents"],
        groups: [{ id: id(1), name: "Group 1" }],
      },
    });
  });
  it("without an open round there is none", async () => {
    const { entry } = enter({ activeGroupId: id(1), secondFactorActive: true, contexts: [context(1)] }, { ...workspace, round: undefined });
    expect((await entry)).toMatchObject({ workspace: { group: { round: undefined } } });
  });
  it("does not let a family in, and asks for nothing of any group", async () => {
    const family = enter({ activeGroupId: id(1), secondFactorActive: false, contexts: [context(1, false)] });
    expect(await family.entry).toEqual({ kind: "not-kraal" });
    expect(family.asked).toEqual(["GET /v1/accounts/me/contexts"]);
    expect(await enter(problem(404, "signup-pending")).entry).toEqual({ kind: "not-kraal" });
  });
  it("stops whoever came in without the second factor before asking for anything of the group", async () => {
    const { entry, asked } = enter({ activeGroupId: id(1), secondFactorActive: false, contexts: [context(1)] });
    expect(await entry).toEqual({ kind: "second-factor" });
    expect(asked).toHaveLength(1);
  });
  it("chooses the only group by itself, and asks which one among several", async () => {
    const one = enter({ secondFactorActive: true, contexts: [context(1), context(4, false)] });
    expect(await one.entry).toMatchObject({ kind: "working" });
    expect(one.asked).toContain("PUT /v1/session/context");
    const several = enter({ activeGroupId: id(4), secondFactorActive: true, contexts: [context(1), context(2), context(4, false)] });
    expect(await several.entry).toMatchObject({ kind: "choose-group", groups: [{ id: id(1) }, { id: id(2) }] });
    expect(several.asked).toHaveLength(1);
  });
});

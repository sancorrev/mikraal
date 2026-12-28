import { describe, expect, it, vi } from "vitest";
import { createKraalApi, type Schemas } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { DESTINATION_IDS, isInside, visibleDestinations } from "@/lib/navigation/destinations";
import { ROUTES } from "@/lib/navigation/routes";
import { bellState } from "@/lib/pending";
import { apiWorkspaceSource } from "@/lib/workspace/api-source";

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
  it("knows which destination a page is in", () => {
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

describe("the workspace from the real API", () => {
  const GROUP = "0193f1a0-0000-7000-8000-000000000214";
  const context = (kraal: boolean, groupId = GROUP) => ({ groupId, groupName: "Brezo 214", family: !kraal, kraal });
  const account = { id: GROUP, email: "marta@example.com", name: "Marta", surnames: "Ibáñez", language: "es-ES", terms: {}, version: 1 };

  function load(contexts: Partial<Schemas["Contexts"]>) {
    const send = vi.fn(async (request: Request) =>
      Response.json(request.url.endsWith("/contexts") ? { secondFactorActive: true, ...contexts } : account),
    );
    const source = apiWorkspaceSource(createKraalApi(send, "https://kraal.example.com"));
    return source.workspace(new AbortController().signal);
  }

  it("takes the active group and the person, and guesses nothing the contract does not say", async () => {
    expect(await load({ activeGroupId: GROUP, contexts: [context(true)] })).toEqual({
      group: { name: "Brezo 214" },
      person: { name: "Marta Ibáñez" },
      destinations: [],
    });
  });
  it("does not let a family in, and asks for the group if none is active", async () => {
    await expect(load({ activeGroupId: GROUP, contexts: [context(false)] })).rejects.toMatchObject({ code: "not-linked-to-group" });
    await expect(load({ contexts: [context(true)] })).rejects.toMatchObject({ code: "no-active-group" });
  });
});

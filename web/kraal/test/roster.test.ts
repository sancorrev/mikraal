import { describe, expect, it, vi } from "vitest";
import { createKraalApi, type Schemas } from "@/lib/api/client";
import { createTransport, type Send } from "@/lib/api/transport";
import { apiHealthRecords } from "@/lib/health/api-source";
import { healthOffer } from "@/lib/health/viewer";
import type { Resource } from "@/lib/resource";
import { appAccess } from "@/lib/roster/app-access";
import { apiRoster } from "@/lib/roster/api-source";
import { isNamed } from "@/lib/roster/search";
import type { AppState } from "@/lib/roster/types";
import type { Summary } from "@/lib/workspace/types";
import { ask, newWorld, refusal } from "./contract";

const LUCIA = "0193f1a0-0000-7000-8000-0000000d0060";
const IKER = "0193f1a0-0000-7000-8000-0000000d0061";
const LEO = "0193f1a0-0000-7000-8000-0000000d0062";

describe("looking for somebody", () => {
  const lucia = { name: "Lucía", surnames: "Herrero de la Peña" };
  it("by the start of any of their names, with or without accents, in any order", () => {
    for (const written of ["", "lucia", "LUCÍ", "herr luc", "pena", " peña  l"]) expect(isNamed(lucia, written), written).toBe(true);
    for (const written of ["ucia", "lucia gomez"]) expect(isNamed(lucia, written), written).toBe(false);
  });
});

describe("whether the family is in the app", () => {
  const member = (...states: AppState[]) => ({ adult: false, guardians: states.map((appState) => ({ personId: "", name: "", surnames: "", appState })) });
  it("tells all, some, invited and nobody", () => {
    expect(appAccess(member("active", "active"))).toBe("all");
    expect(appAccess(member("active", "invitation-sent"))).toBe("some");
    expect(appAccess(member("not-invited", "invitation-sent"))).toBe("invited");
    expect(appAccess(member("invitation-rejected"))).toBe("none");
    expect(appAccess(member())).toBe("none");
  });
  it("of an adult, their own account is the one that counts", () => {
    expect(appAccess({ ...member("active"), adult: true, holder: { appState: "not-invited", confirmed: false } })).toBe("none");
  });
});

describe("offering to open a health record", () => {
  const summary = (...keys: string[]): Resource<Summary> => ({
    status: "ready",
    data: { areas: keys.map((key) => ({ key, count: 0, inbox: { name: key, filter: {} } })), unavailable: [], complete: true, generatedAt: "" },
  });
  const troop = { id: "t", name: "Tropa", type: "troop" as const };
  it("needs the server to say both things: that they review health and that this section is theirs", () => {
    const coordinator = [{ role: "section_coordinator" as const, section: troop }];
    expect(healthOffer(summary("health"), coordinator, "t")).toBe("offered");
    expect(healthOffer(summary("health"), coordinator, "c")).toBe("not-offered");
    expect(healthOffer(summary("documents"), coordinator, "t")).toBe("not-offered");
    // Somebody of the secretary's who also coordinates a section sees everybody, but only opens theirs.
    expect(healthOffer(summary("health"), [{ role: "secretary" }, ...coordinator], "c")).toBe("not-offered");
    expect(healthOffer(summary("health"), [{ role: "group_coordinator" }], undefined)).toBe("offered");
    expect(healthOffer(summary("health"), [{ role: "scouter", section: troop }], "t")).toBe("not-offered");
  });
  it("without an answer it is not offered, and it is said that it is not known", () => {
    expect(healthOffer({ status: "loading" }, [{ role: "group_coordinator" }], "t")).toBe("unknown");
    expect(healthOffer(summary(), [{ role: "treasurer" }], "t")).toBe("not-offered");
  });
});

describe("the invented server, as the contract says", () => {
  it("gives each position the members it sees", () => {
    const names = (persona: "secretary" | "scouter") =>
      ask<Schemas["Roster"]>("GET", "/v1/kraal/members", { world: newWorld(), persona }).members.map(({ name }) => name);
    expect(names("secretary")).toHaveLength(6);
    expect(names("scouter")).toEqual(["Lucía", "Iker"]);
    expect(refusal(() => ask("GET", "/v1/kraal/members", { world: newWorld(), persona: "treasurer" }))).toBe("forbidden");
    expect(refusal(() => ask("GET", `/v1/kraal/members/${LEO}`, { world: newWorld(), persona: "scouter" }))).toBe("not-found");
  });
  it("the record tells what is waiting, and the health goes apart", () => {
    const record = ask<Schemas["MemberRecord"]>("GET", `/v1/kraal/members/${LUCIA}`, { world: newWorld() });
    expect(record.pendingDataChangeId).toBeDefined();
    const health = (id: string) => ask<Schemas["KraalHealthRecord"]>("GET", `/v1/kraal/members/${id}/health`, { world: newWorld() });
    expect(health(LUCIA)).toMatchObject({ accessRecorded: true, approved: { outcome: "approved" } });
    // The approved one, not what is waiting.
    expect(JSON.stringify(health(LUCIA))).not.toContain("Calmazul");
    expect(health(IKER).approved).toBeUndefined();
    expect(health(IKER).pendingChange).toBeDefined();
    expect(refusal(() => ask("GET", `/v1/kraal/members/${LUCIA}/health`, { world: newWorld(), persona: "secretary" }))).toBe("forbidden");
  });
});

describe("what leaves for the server", () => {
  const api = (send: Send) => createKraalApi(createTransport({ send, wait: () => Promise.resolve() }), "https://kraal.example.com");
  const never = new AbortController().signal;
  it("no names in the address of the roster", async () => {
    const send = vi.fn<Send>(async () => Response.json({ members: [] }));
    expect(await apiRoster(api(send)).members(never)).toEqual([]);
    expect(new URL(send.mock.calls[0]![0].url).search).toBe("");
  });
  it("a health record is asked for once, even if it fails", async () => {
    const send = vi.fn<Send>(async () => Response.json({ code: "unavailable" }, { status: 503 }));
    await expect(apiHealthRecords(api(send)).open("0193", never)).rejects.toMatchObject({ code: "unavailable" });
    expect(send).toHaveBeenCalledOnce();
  });
});

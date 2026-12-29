import { describe, expect, it, vi } from "vitest";
import { createKraalApi, type Schemas } from "@/lib/api/client";
import { createTransport, type Send } from "@/lib/api/transport";
import { apiHealthRecords } from "@/lib/health/api-source";
import { healthOffer } from "@/lib/health/viewer";
import type { Resource } from "@/lib/resource";
import { FAKE_PEOPLE } from "@/lib/fake/people";
import { appAccess } from "@/lib/roster/app-access";
import { apiRoster } from "@/lib/roster/api-source";
import type { DocumentType } from "@/lib/document-types/types";
import { askable, familiesOf, unreachable } from "@/lib/roster/asking";
import { isNamed } from "@/lib/roster/search";
import type { AppState, RosterMember } from "@/lib/roster/types";
import { uuidv7 } from "@/lib/uuid";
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

describe("asking several families for a document", () => {
  const world = newWorld();
  const members = ask<Schemas["Roster"]>("GET", "/v1/kraal/members", { world }).members;
  const types = ask<Schemas["DocumentTypes"]>("GET", "/v1/kraal/document-types", { world, query: { archived: "true" } }).types;
  const [lucia, iker, leo] = members;
  const offered = (persona: keyof typeof FAKE_PEOPLE, some: Schemas["RosterMember"][]) =>
    askable(types, FAKE_PEOPLE[persona].roles, some).map(({ name }) => name).sort();

  it("only what whoever asks reviews for every one of them, in use and with a text", () => {
    expect(offered("group-coordinator", [lucia!, leo!])).toEqual(["Derechos de imagen", "Documento de identidad", "Tarjeta sanitaria"]);
    expect(offered("secretary", [lucia!, leo!])).toEqual(["Derechos de imagen", "Documento de identidad"]);
    expect(offered("section-coordinator", [lucia!, iker!])).toEqual(["Tarjeta sanitaria"]);
    expect(offered("section-coordinator", [lucia!, leo!])).toEqual([]);
    expect(offered("scouter", [lucia!])).toEqual([]);
  });
  it("a text to sign, only in the sections it was written for; what is handed in, in any", () => {
    const only = (documentClass: DocumentType["documentClass"]) =>
      types.filter((type) => type.documentClass === documentClass && !type.archived && (documentClass === "provide" || type.currentTextVersion !== undefined))
        .map((type) => ({ ...type, appliesTo: { allSections: false, sectionIds: [lucia!.section!.id] } }));
    const count = (documentClass: DocumentType["documentClass"], ...some: RosterMember[]) => askable(only(documentClass), FAKE_PEOPLE["group-coordinator"].roles, some).length;
    expect(count("read-and-sign", lucia!)).toBe(1);
    expect(count("read-and-sign", lucia!, leo!)).toBe(0);
    expect(count("provide", lucia!, leo!)).toBe(2);
  });
  it("counts families and not children: siblings share a guardian, also through another one", () => {
    const child = (id: string, ...guardians: string[]) =>
      ({ id, name: id, surnames: "", adult: false, guardians: guardians.map((personId) => ({ personId, name: "", surnames: "", appState: "not-invited" as const })) });
    const families = familiesOf([child("a", "1"), child("b", "2"), child("c", "1", "2"), child("d", "3"), child("e")]);
    expect(families.map((family) => family.length).sort()).toEqual([1, 1, 3]);
    expect(unreachable(families)).toBe(3);
  });
  it("asks for all of them or for nobody", () => {
    const body = (memberIds: string[]) => ({ id: uuidv7(), documentTypeId: types.find(({ name }) => name === "Tarjeta sanitaria")!.id, memberIds });
    const send = (some: string[]) => ask("POST", "/v1/kraal/document-requests", { world, persona: "section-coordinator", body: body(some) });
    expect(refusal(() => send([lucia!.id, leo!.id]))).toBe("not-found");
    expect(() => send([lucia!.id, iker!.id])).not.toThrow();
    const { documents } = ask<Schemas["MemberDocuments"]>("GET", `/v1/kraal/members/${iker!.id}/documents`, { world });
    expect(documents.find(({ documentType }) => documentType.name === "Tarjeta sanitaria")).toMatchObject({ requested: true, status: "missing" });
  });
  it("tells a «No» in the list, and only that", () => {
    expect(members.filter(({ refusedConsents }) => refusedConsents?.length).map(({ name }) => name)).toEqual(["Noa"]);
  });
  it("what is under review is only opened by whoever reviews it", () => {
    const of = (persona: "secretary" | "group-coordinator") =>
      ask<Schemas["MemberDocuments"]>("GET", `/v1/kraal/members/${lucia!.id}/documents`, { world: newWorld(), persona }).documents.find(({ documentType }) => documentType.category === "medical")!;
    expect(of("group-coordinator")).toMatchObject({ pendingReview: true, openRequestId: expect.any(String), current: expect.anything() });
    expect(of("secretary")).not.toHaveProperty("openRequestId");
    expect(of("secretary")).not.toHaveProperty("current");
  });
});

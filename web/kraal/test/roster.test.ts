import { describe, expect, it, vi } from "vitest";
import { createKraalApi, type Schemas } from "@/lib/api/client";
import { createTransport, type Send } from "@/lib/api/transport";
import { apiHealthRecords } from "@/lib/health/api-source";
import { healthOffer } from "@/lib/health/viewer";
import type { Resource } from "@/lib/resource";
import { FAKE_PEOPLE } from "@/lib/fake/people";
import { appAccess } from "@/lib/roster/app-access";
import { apiRoster } from "@/lib/roster/api-source";
import { familiesOf, unreachable } from "@/lib/roster/asking";
import { isNamed } from "@/lib/roster/search";
import { memberInBrief } from "@/components/roster/in-brief";
import { catalogue, type Translate } from "@/lib/i18n";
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

describe("somebody of the roster on a phone", () => {
  const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
  const guardian = (name: string, appState: AppState) => ({ personId: name, name, surnames: "Rey", appState });
  const member = (part: Partial<RosterMember>): RosterMember => ({
    id: "a", name: "Vega", surnames: "Montes", adult: false, section: { id: "s", name: "Tropa" } as RosterMember["section"], guardians: [guardian("Rosa", "active")], pendingDocuments: 0, ...part,
  });
  const said = (part: Partial<RosterMember>, wasAsked = false) => memberInBrief(t, member(part), wasAsked);
  const statuses = (...args: Parameters<typeof said>) => said(...args).statuses.map(({ label }) => label);

  it("only what asks for something, whole; if there is nothing, that it is up to date", () => {
    expect(statuses({})).toEqual(["Al día"]);
    expect(statuses({ pendingDocuments: 1 })).toEqual(["Falta 1 documento"]);
    expect(statuses({ pendingDocuments: 2, guardians: [guardian("Rosa", "not-invited")] })).toEqual(["Faltan 2 documentos", "Sin cuenta en la app"]);
    expect(statuses({ pendingDocuments: 1 }, true)).toEqual(["Falta 1 documento", "Recién pedido"]);
  });
  it("nothing of what the server has not said, and always a «No»", () => {
    expect(statuses({ pendingDocuments: undefined })).toEqual([]);
    expect(statuses({ refusedConsents: [{ documentTypeId: "d", name: "Derechos de imagen" }] })).toEqual(["Al día", "No autoriza: Derechos de imagen"]);
  });
  it("who is behind them: guardians, an adult, or nobody", () => {
    expect(said({ guardians: [guardian("Rosa", "active"), guardian("Luis", "active")] }).details).toEqual([{ label: "Tutores", text: "Rosa Rey, Luis Rey" }]);
    expect(said({ adult: true, guardians: [] }).details).toEqual([{ text: "Mayor de edad" }]);
    expect(said({ guardians: [] }).details).toEqual([{ text: "Sin tutores" }]);
    expect(said({ section: undefined }).aside).toBe("Sin sección");
  });
});

describe("asking several families for a document", () => {
  const world = newWorld();
  const members = ask<Schemas["Roster"]>("GET", "/v1/kraal/members", { world }).members;
  const [lucia, iker, leo] = members;
  const optionsFor = (persona: keyof typeof FAKE_PEOPLE, some: Schemas["RosterMember"][], among = world) =>
    ask<Schemas["DocumentRequestOptions"]>("POST", "/v1/kraal/document-requests/options", { world: among, persona, body: { memberIds: some.map(({ id }) => id) } }).options;
  const offered = (persona: keyof typeof FAKE_PEOPLE, some: Schemas["RosterMember"][]) => optionsFor(persona, some).map(({ name }) => name);

  it("only what whoever asks reviews for every one of them, in use and with a text", () => {
    expect(offered("group-coordinator", [lucia!, leo!])).toEqual(["Derechos de imagen", "Documento de identidad", "Tarjeta sanitaria"]);
    expect(offered("secretary", [lucia!, leo!])).toEqual(["Derechos de imagen", "Documento de identidad"]);
    expect(offered("section-coordinator", [lucia!, iker!])).toEqual(["Tarjeta sanitaria"]);
    expect(offered("scouter", [lucia!])).toEqual([]);
    expect(refusal(() => optionsFor("section-coordinator", [lucia!, leo!]))).toBe("not-found");
  });
  it("a text to sign, only in the sections it was written for; what is handed in, in any", () => {
    const narrow = newWorld();
    for (const type of narrow.documentTypes) type.appliesTo = { allSections: false, sectionIds: [lucia!.section!.id] };
    const classes = (...some: RosterMember[]) => optionsFor("group-coordinator", some, narrow).map(({ documentClass }) => documentClass).sort();
    expect(classes(lucia!)).toEqual(["provide", "provide", "read-and-sign"]);
    expect(classes(lucia!, leo!)).toEqual(["provide", "provide"]);
  });
  it("says who needs each one: not whoever has it up to date, signed or under review", () => {
    const need = Object.fromEntries(optionsFor("group-coordinator", [lucia!, iker!]).map(({ name, ...option }) => [name, option]));
    expect(need["Tarjeta sanitaria"]).toMatchObject({ memberIds: [iker!.id], settledMemberIds: [lucia!.id] });
    expect(need["Documento de identidad"]).toMatchObject({ memberIds: [lucia!.id], settledMemberIds: [iker!.id] });
    expect(need["Derechos de imagen"]).toMatchObject({ memberIds: [iker!.id], settledMemberIds: [lucia!.id] });
  });
  it("counts families and not children: siblings share a guardian, also through another one", () => {
    const child = (id: string, ...guardians: string[]) =>
      ({ id, name: id, surnames: "", adult: false, guardians: guardians.map((personId) => ({ personId, name: "", surnames: "", appState: "not-invited" as const })) });
    const families = familiesOf([child("a", "1"), child("b", "2"), child("c", "1", "2"), child("d", "3"), child("e")]);
    expect(families.map((family) => family.length).sort()).toEqual([1, 1, 3]);
    expect(unreachable(families)).toBe(3);
  });
  it("asks for all of them or for nobody, but whoever has it already", () => {
    const types = ask<Schemas["DocumentTypes"]>("GET", "/v1/kraal/document-types", { world }).types;
    const body = (memberIds: string[]) => ({ id: uuidv7(), documentTypeId: types.find(({ name }) => name === "Tarjeta sanitaria")!.id, memberIds });
    const send = (some: string[]) => ask<Schemas["DocumentRequest"]>("POST", "/v1/kraal/document-requests", { world, persona: "section-coordinator", body: body(some) });
    expect(refusal(() => send([lucia!.id, leo!.id]))).toBe("not-found");
    // Lucía's is under review: hers is not asked for again.
    expect(send([lucia!.id, iker!.id])).toMatchObject({ memberIds: [iker!.id], settledMemberIds: [lucia!.id] });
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

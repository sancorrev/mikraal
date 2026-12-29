import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { isEmail, lastInvitation, openInvitation, repeatedEmails } from "@/lib/families/inviting";
import { peopleOf } from "@/lib/families/people";
import type { PersonaId } from "@/lib/fake/simulation";
import type { Invitation } from "@/lib/families/types";
import type { RosterMember } from "@/lib/roster/types";
import { uuidv7 } from "@/lib/uuid";
import { ask, newWorld, refusal } from "./contract";

const VEGA = "0193f1a0-0000-7000-8000-0000000d0063";
const ROSA = "0193f1a0-0000-7000-8000-0000000e0030";
const JAVIER = "0193f1a0-0000-7000-8000-0000000e0001";
const ANA = "0193f1a0-0000-7000-8000-0000000e0000";

const roster = (world = newWorld()) => ask<Schemas["Roster"]>("GET", "/v1/kraal/members", { world }).members;
const recordOf = (id: string, world: ReturnType<typeof newWorld>, persona?: PersonaId) => ask<Schemas["MemberRecord"]>("GET", `/v1/kraal/members/${id}`, { world, persona });

describe("who can have an account", () => {
  const child = (id: string, name: string, guardians: RosterMember["guardians"], more: Partial<RosterMember> = {}): RosterMember => ({ id, name, surnames: "Prueba", adult: false, guardians, ...more });
  const mother = { personId: "m", name: "Eva", surnames: "Prueba", appState: "active" as const };

  it("a mother of two is one person, with both", () => {
    const people = peopleOf([child("1", "Olmo", [mother]), child("2", "Bruna", [mother])]);
    expect(people.map(({ id, members }) => [id, members.map(({ name }) => name)])).toEqual([["m", ["Olmo", "Bruna"]]]);
  });
  it("an adult member who is somebody's mother too is still one person", () => {
    const people = peopleOf([
      child("m", "Eva", [], { adult: true, holder: { appState: "active", confirmed: false } }),
      child("1", "Olmo", [mother]),
    ]);
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({ confirmed: false, members: [{ id: "m" }, { id: "1" }] });
  });
  it("a child is nobody who can be invited", () => {
    expect(peopleOf(roster()).some(({ id }) => id === VEGA)).toBe(false);
  });
});

describe("the addresses", () => {
  it("only stops what cannot be one", () => {
    for (const good of ["a@b.es", " ana.campos+scouts@example.com "]) expect(isEmail(good), good).toBe(true);
    for (const bad of ["", "ana", "ana@", "@b.es", "ana@casa", "ana@b..es", "a b@c.es", "a@b.es, c@d.es"]) expect(isEmail(bad), bad).toBe(false);
  });
  it("finds the ones written twice, whatever the capitals", () => {
    expect(repeatedEmails(["a@b.es", "A@B.es ", "c@d.es", "", ""])).toEqual(["a@b.es"]);
  });
});

describe("the invitations of somebody", () => {
  const sent = (id: string, status: Invitation["status"], createdAt: string): Invitation => ({ id, personId: "p", email: "a@b.es", status, createdAt, expiresIn: "2099-01-01T00:00:00Z" });
  const all = [sent("1", "cancelled", "2026-01-01T00:00:00Z"), sent("3", "submitted", "2026-03-01T00:00:00Z"), sent("2", "expired", "2026-02-01T00:00:00Z")];
  it("the last one says how things are, and only a pending one opens the door", () => {
    expect(lastInvitation(all, "p")?.id).toBe("3");
    expect(openInvitation(all, "p")?.id).toBe("3");
    expect(openInvitation(all.filter(({ id }) => id !== "3"), "p")).toBeUndefined();
    expect(lastInvitation(all, "other")).toBeUndefined();
  });
});

describe("the invented server, as the contract says", () => {
  const invite = (world: ReturnType<typeof newWorld>, personId: string, email = "nueva@example.com") =>
    ask<Schemas["InvitationsSent"]>("POST", "/v1/kraal/invitations", { world, body: { invitations: [{ id: uuidv7(), personId, email }] } }).invitations[0]!;

  it("sending another one cancels the one there was, and cancelling leaves nobody invited", () => {
    const world = newWorld();
    const first = invite(world, ROSA);
    const second = invite(world, ROSA, "corregida@example.com");
    const { invitations = [], guardians } = recordOf(VEGA, world);
    expect(invitations.find(({ id }) => id === first.id)?.status).toBe("cancelled");
    expect(openInvitation(invitations, ROSA)?.email).toBe("corregida@example.com");
    expect(guardians[0]?.appState).toBe("invitation-sent");
    ask("DELETE", `/v1/kraal/invitations/${second.id}`, { world });
    expect(recordOf(VEGA, world).guardians[0]?.appState).toBe("not-invited");
    expect(refusal(() => ask("DELETE", `/v1/kraal/invitations/${second.id}`, { world }))).toBe("conflict");
  });
  it("invites all of them or none", () => {
    const world = newWorld();
    const body = { invitations: [JAVIER, ANA].map((personId) => ({ id: uuidv7(), personId, email: "x@example.com" })) };
    expect(refusal(() => ask("POST", "/v1/kraal/invitations", { world, body }))).toBe("conflict");
    expect(recordOf("0193f1a0-0000-7000-8000-0000000d0060", world).invitations).toHaveLength(1);
  });
  it("the addresses come with the record only for whoever invites, and the reasons for whoever changes the rights", () => {
    const LUCIA = "0193f1a0-0000-7000-8000-0000000d0060";
    const given = (persona: PersonaId) => {
      const { invitations, rightsHistory } = recordOf(LUCIA, newWorld(), persona);
      return [invitations !== undefined, rightsHistory !== undefined];
    };
    expect(given("group-coordinator")).toEqual([true, true]);
    expect(given("secretary")).toEqual([true, false]);
    expect(given("section-coordinator")).toEqual([false, false]);
    expect(given("scouter")).toEqual([false, false]);
  });
  it("answering a request twice is answering it once, and only for whoever manages families", () => {
    const world = newWorld();
    const requests = () => ask<Schemas["LinkRequests"]>("GET", "/v1/kraal/link-requests", { world }).requests;
    const [first] = requests();
    for (const _ of [1, 2]) ask("POST", `/v1/kraal/link-requests/${first!.id}/handle`, { world });
    expect(requests()).toHaveLength(1);
    for (const persona of ["section-coordinator", "scouter"] as const) {
      expect(refusal(() => ask("GET", "/v1/kraal/link-requests", { world, persona }))).toBe("forbidden");
    }
  });
});

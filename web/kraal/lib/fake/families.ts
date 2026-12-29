import type { Schemas } from "../api/client";
import { FakeProblem, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import type { FakeMember } from "./members";
import { FAKE_PEOPLE } from "./people";

type Invitation = Schemas["KraalInvitation"];
export type FakeLinkRequest = Schemas["LinkRequests"]["requests"][number];

const DAYS_14 = 14 * 86_400_000;
const request = (n: number) => `0193f1a0-0000-7000-8000-0000000f20${String(n).padStart(2, "0")}`;

/** One that matches somebody of the invented roster, whose mother has no account, and one that does not. */
export const fakeLinkRequests = (): FakeLinkRequest[] => [
  { id: request(1), name: "Vega", surnames: "Montes Rey", birthDate: "2019-04-18", createdAt: "2026-11-02T20:41:00Z", matches: "0193f1a0-0000-7000-8000-0000000d0063" },
  { id: request(2), name: "Bea", surnames: "Montes", birthDate: "2019-04-19", createdAt: "2026-11-03T09:12:00Z" },
];

export const linkRequestsOf = ({ persona, world }: FakeRequest): FakeLinkRequest[] =>
  FAKE_PEOPLE[persona].reach.families ? world.linkRequests : [];

function requireFamilies({ persona }: FakeRequest) {
  if (!FAKE_PEOPLE[persona].reach.families) throw new FakeProblem(403, "forbidden");
}

/** Where the account of somebody is written: in the record of each of their children, or in their own. */
const placesOf = (members: readonly FakeMember[], personId: string) =>
  members.flatMap((member) => [
    ...(member.id === personId && member.holder ? [{ member, whose: member.holder }] : []),
    ...member.guardians.filter((one) => one.personId === personId).map((whose) => ({ member, whose })),
  ]);

function change(members: readonly FakeMember[], personId: string, appState: Schemas["AppState"], apply: (all: Invitation[]) => Invitation[]) {
  for (const { member, whose } of placesOf(members, personId)) {
    whose.appState = appState;
    member.invitations = apply(member.invitations);
  }
}

const cancelled = (all: Invitation[], personId: string) =>
  all.map((one) => (one.personId === personId && one.status === "submitted" ? { ...one, status: "cancelled" as const } : one));

const invite: Operation = (request) => {
  requireFamilies(request);
  const { members } = request.world;
  const { invitations } = request.body as Schemas["InvitationBatch"];
  // In `overtaken`, the first of them has just come in with the invitation they had.
  if (request.scenario === "overtaken") change(members, invitations[0]!.personId, "active", (all) => all);
  const sent = invitations.map((one): Invitation => ({ ...one, email: one.email.trim().toLowerCase(), status: "submitted", createdAt: now(), expiresIn: new Date(Date.now() + DAYS_14).toISOString() }));
  for (const { personId } of sent) {
    const places = placesOf(members, personId);
    if (places.length === 0 || places.some(({ whose }) => whose.appState === "active")) throw new FakeProblem(409, "conflict");
  }
  for (const one of sent) change(members, one.personId, "invitation-sent", (all) => [one, ...cancelled(all, one.personId)]);
  return ok<Schemas["InvitationsSent"]>({ invitations: sent });
};

const cancel: Operation = (request) => {
  requireFamilies(request);
  const { members } = request.world;
  const found = members.flatMap(({ invitations }) => invitations).find(({ id }) => id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  // In `overtaken`, it has just been accepted.
  if (request.scenario === "overtaken" && found.status === "submitted") {
    change(members, found.personId, "active", (all) => all.map((one) => (one.id === found.id ? { ...one, status: "accepted" } : one)));
    throw new FakeProblem(409, "conflict");
  }
  if (found.status !== "submitted") throw new FakeProblem(409, "conflict");
  change(members, found.personId, "not-invited", (all) => cancelled(all, found.personId));
  return { status: 204 };
};

const inbox: Operation = (request) => {
  requireFamilies(request);
  return ok<Schemas["LinkRequests"]>({ requests: linkRequestsOf(request) });
};

/** Saying it twice is the same as once, as the real one does. */
const handle: Operation = (request) => {
  requireFamilies(request);
  const { world } = request;
  world.linkRequests = world.linkRequests.filter(({ id }) => id !== request.id);
  return { status: 204 };
};

export const familyOperations: Operations = {
  "POST /v1/kraal/invitations": invite,
  "DELETE /v1/kraal/invitations/{id}": cancel,
  "GET /v1/kraal/link-requests": inbox,
  "POST /v1/kraal/link-requests/{id}/handle": handle,
};

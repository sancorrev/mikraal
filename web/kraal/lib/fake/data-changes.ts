import type { Schemas } from "../api/client";
import { memberName, memberOf, type FakeMember } from "./members";
import { ALREADY_RESOLVED, FakeProblem, isReached, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_PEOPLE } from "./people";

type Field = Schemas["DataField"];
type MemberData = Schemas["MemberData"];
type Decision = Schemas["FieldDecision"];

/** What is kept of a request: what the record has now is looked up each time, until it is resolved. */
export interface FakeDataChange
  extends Omit<Schemas["KraalDataChange"], "member" | "current" | "currentChanged" | "canResolve" | "outsideSectionAge"> {
  memberId: string;
  currentAtResolution?: MemberData;
  /** The invented server does not know the ages of the sections. */
  isOutsideSection?: boolean;
}

const id = (n: number) => `0193f1a0-0000-7000-8000-0000000da0${String(n).padStart(2, "0")}`;
const person = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${n}`;

const sent = (n: number, one: Pick<FakeDataChange, "memberId" | "before" | "value" | "submittedAt" | "submittedBy" | "isOutsideSection">): FakeDataChange => ({
  id: id(n),
  status: "submitted",
  fields: Object.keys(one.value) as Field[],
  decisions: [],
  capacity: "guardian",
  ...one,
});

/** Invented requests: one whose address changed meanwhile, one that leaves the ages of its section and a short one. */
export const fakeDataChanges = (): FakeDataChange[] => [
  sent(1, {
    memberId: person(60),
    before: { address: { line: "Calle del Olmo 14, 2.º A", postalCode: "28012", municipality: "Madrid" }, phone: "600 111 222" },
    value: { address: { line: "Paseo de los Tilos 8, 1.º C", postalCode: "28045", municipality: "Madrid" }, phone: "600 999 000" },
    submittedAt: "2026-10-30T17:20:00Z",
    submittedBy: { name: "Ana", surnames: "Campos" },
  }),
  sent(2, {
    memberId: person(61),
    before: { birthDate: "2013-06-30" },
    value: { birthDate: "2010-06-30" },
    submittedAt: "2026-11-01T10:02:00Z",
    submittedBy: { name: "Beatriz", surnames: "Ramos" },
    isOutsideSection: true,
  }),
  sent(3, {
    memberId: person(62),
    before: { school: "Colegio San Isidro" },
    value: { school: "Colegio Los Almendros" },
    submittedAt: "2026-11-02T20:41:00Z",
    submittedBy: { name: "Paula", surnames: "Mena" },
  }),
];

const only = (member: MemberData, fields: readonly Field[]): MemberData =>
  Object.fromEntries(fields.flatMap((field) => (member[field] === undefined ? [] : [[field, member[field]]])));

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function view({ memberId, currentAtResolution, isOutsideSection = false, ...change }: FakeDataChange, members: readonly FakeMember[]) {
  const member = memberOf(members, memberId);
  const current = currentAtResolution ?? only(member, change.fields);
  return {
    ...change,
    member: memberName(member),
    current,
    currentChanged: change.fields.filter((field) => !isSame(change.before[field], current[field])),
    outsideSectionAge: isOutsideSection,
    canResolve: change.status === "submitted",
  } satisfies Schemas["KraalDataChange"];
}

export const dataChangesOf = ({ persona, world }: FakeRequest) =>
  world.dataChanges.filter(({ memberId }) => isReached(FAKE_PEOPLE[persona].reach.dataChanges, memberOf(world.members, memberId).section));

function changeOf(request: FakeRequest) {
  if (!FAKE_PEOPLE[request.persona].reach.dataChanges) throw new FakeProblem(403, "forbidden");
  const found = dataChangesOf(request).find((one) => one.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}

const inbox: Operation = (request) =>
  ok<Schemas["DataChangeInbox"]>({
    changeRequests: dataChangesOf(request)
      .filter((one) => one.status === "submitted")
      .map(({ id, memberId, fields, submittedAt }) => ({ id, fields, submittedAt, member: memberName(memberOf(request.world.members, memberId)) })),
  });

const change: Operation = (request) => ok(view(changeOf(request), request.world.members));

function settle(found: FakeDataChange, decisions: Decision[], members: readonly FakeMember[], resolvedBy: Schemas["PersonName"]) {
  const member = memberOf(members, found.memberId);
  const approved = decisions.filter(({ decision }) => decision === "approve").map(({ field }) => field);
  found.currentAtResolution = only(member, found.fields);
  for (const field of approved) Object.assign(member, { [field]: found.value[field] });
  found.status = approved.length === 0 ? "rejected" : approved.length === decisions.length ? "approved" : "adjusted";
  Object.assign(found, { decisions, resolvedAt: now(), resolvedBy });
}

const resolve: Operation = (request) => {
  const found = changeOf(request);
  const { members } = request.world;
  if (request.scenario === "overtaken" && found.status === "submitted") {
    settle(found, found.fields.map((field) => ({ field, decision: "approve" })), members, { name: "Pablo", surnames: "Ruiz" });
  }
  if (found.status !== "submitted") throw new FakeProblem(409, ALREADY_RESOLVED);
  const { decisions } = request.body as Schemas["DataChangeResolution"];
  const isWhole = decisions.length === found.fields.length && found.fields.every((field) => decisions.some((one) => one.field === field));
  if (!isWhole || decisions.some(({ decision, reason }) => decision === "reject" && !reason?.trim())) throw new FakeProblem(400, "invalid-request");
  const { name, surnames } = FAKE_PEOPLE[request.persona];
  settle(found, decisions, members, { name, surnames });
  return ok(view(found, members));
};

export const dataChangeOperations: Operations = {
  "GET /v1/kraal/data-change-requests": inbox,
  "GET /v1/kraal/data-change-requests/{id}": change,
  "POST /v1/kraal/data-change-requests/{id}/resolve": resolve,
};

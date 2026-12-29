import type { Schemas } from "../api/client";
import { memberName, memberOf } from "./members";
import { ALREADY_RESOLVED, FakeProblem, isReached, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_PEOPLE } from "./people";

type Content = Schemas["HealthContent"];

/** What is kept of a change. The approved version it is compared with is the one of the record. */
export type FakeHealthChange = Omit<Schemas["KraalHealthChange"], "member" | "current" | "changes" | "canResolve"> & { memberId: string };
export interface FakeHealthRecord {
  memberId: string;
  approved: Schemas["KraalHealthVersion"];
}

const id = (n: number) => `0193f1a0-0000-7000-8000-0000000ea00${n}`;
const person = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${n}`;
const field = (n: number) => `0193f1a0-0000-7000-8000-0000000ef00${n}`;

export const FAKE_HEALTH_FORM: Schemas["HealthForm"] = {
  fields: [
    { id: field(1), label: "¿Sabe nadar?", kind: "yes-no" },
    { id: field(2), label: "¿Cómo duerme fuera de casa?", kind: "text" },
  ],
};

const NOTHING_SAID: Content = {
  allergies: { answer: "unanswered", items: [] },
  medication: { answer: "unanswered", items: [] },
  diet: { answer: "unanswered" },
  conditions: { answer: "unanswered" },
  observations: { answer: "unanswered" },
  emergencyContacts: [],
};

/** Invented, and with words that are nowhere else: the tests look for them where they must not be. */
const LUCIA: Content = {
  allergies: { answer: "yes", items: [{ what: "Macadamias", reaction: "Ronchas en los brazos", action: "Avisar a su madre" }] },
  medication: { answer: "yes", items: [{ name: "Respirolina", dose: "1 cápsula", schedule: "Con el desayuno", carriesIt: false }] },
  diet: { answer: "no" },
  conditions: { answer: "unanswered" },
  observations: { answer: "yes", details: "Se marea en autobús si va detrás." },
  emergencyContacts: [{ name: "Ana Campos", phone: "600 010 101", relationship: "mother" }],
  extraFields: [{ fieldId: field(1), answer: "yes" }],
};

export const fakeHealthRecords = (): FakeHealthRecord[] => [
  {
    memberId: person(60),
    approved: { content: structuredClone(LUCIA), reviewedAt: "2026-09-20T18:00:00Z", outcome: "approved", reviewedBy: { name: "Nuria", surnames: "Pardo" } },
  },
  {
    memberId: person(62),
    approved: {
      content: { ...structuredClone(NOTHING_SAID), allergies: { answer: "no", items: [] } },
      reviewedAt: "2026-09-22T18:00:00Z",
      outcome: "adjusted",
      reviewedBy: { name: "Marta", surnames: "Ibáñez" },
    },
  },
];

const sent = (one: Pick<FakeHealthChange, "id" | "memberId" | "submitted" | "submittedAt" | "submittedBy">): FakeHealthChange => ({
  status: "submitted",
  capacity: "guardian",
  ...structuredClone(one),
});

/** One that changes several things, somebody's first record and one that only answers what was unanswered. */
export const fakeHealthChanges = (): FakeHealthChange[] => [
  sent({
    id: id(1),
    memberId: person(60),
    submitted: {
      ...LUCIA,
      medication: {
        answer: "yes",
        items: [
          { name: "Respirolina", dose: "2 cápsulas", schedule: "Con el desayuno", carriesIt: false },
          { name: "Calmazul", dose: "5 ml", carriesIt: true },
        ],
      },
      conditions: { answer: "no" },
      emergencyContacts: [...LUCIA.emergencyContacts, { name: "Javier Herrero", phone: "600 020 202", relationship: "father" }],
    },
    submittedAt: "2026-10-31T09:15:00Z",
    submittedBy: { name: "Ana", surnames: "Campos" },
  }),
  sent({
    id: id(2),
    memberId: person(61),
    submitted: {
      ...NOTHING_SAID,
      allergies: { answer: "no", items: [] },
      diet: { answer: "yes", details: "Sin gluten: celiaquía diagnosticada." },
      emergencyContacts: [{ name: "Beatriz Ramos", phone: "600 030 303", relationship: "mother" }],
    },
    submittedAt: "2026-11-01T12:30:00Z",
    submittedBy: { name: "Beatriz", surnames: "Ramos" },
  }),
  sent({
    id: id(3),
    memberId: person(62),
    submitted: { ...NOTHING_SAID, allergies: { answer: "no", items: [] }, conditions: { answer: "yes", details: "Esguince de tobillo en octubre." } },
    submittedAt: "2026-11-02T19:00:00Z",
    submittedBy: { name: "Paula", surnames: "Mena" },
  }),
];

const BLOCKS = ["allergies", "medication", "diet", "conditions", "observations", "emergencyContacts", "extraFields"] as const;
/** The real server says it with more detail, `medication.items[0].dose`; whoever reads it only needs the block. */
const changesOf = (before: Content, after: Content) => BLOCKS.filter((block) => JSON.stringify(before[block]) !== JSON.stringify(after[block]));

/** The changes this position reviews. Whoever reviews none gets an empty list, as in the real server. */
export const healthChangesOf = ({ persona, world }: FakeRequest) =>
  world.healthChanges.filter(({ memberId }) => isReached(FAKE_PEOPLE[persona].reach.health, memberOf(world.members, memberId).section));

function view({ memberId, ...change }: FakeHealthChange, { world }: FakeRequest) {
  const current = world.healthRecords.find((one) => one.memberId === memberId)?.approved.content;
  return {
    ...change,
    member: memberName(memberOf(world.members, memberId)),
    current,
    changes: current ? changesOf(current, change.submitted) : [],
    canResolve: change.status === "submitted",
  } satisfies Schemas["KraalHealthChange"];
}

function changeOf(request: FakeRequest) {
  if (!request.world.healthChanges.some((one) => one.id === request.id)) throw new FakeProblem(404, "not-found");
  const found = healthChangesOf(request).find((one) => one.id === request.id);
  if (!found) throw new FakeProblem(403, "forbidden");
  return found;
}

const inbox: Operation = (request) =>
  ok<Schemas["HealthChangeInbox"]>({
    changeRequests: healthChangesOf(request)
      .filter(({ status }) => status === "submitted")
      .map(({ id, memberId, submittedAt }) => ({ id, kind: "health-record", submittedAt, member: memberName(memberOf(request.world.members, memberId)) })),
  });

const change: Operation = (request) => ok(view(changeOf(request), request));

type Resolution = Pick<FakeHealthChange, "status" | "result" | "familyMessage">;

function settle(found: FakeHealthChange, resolution: Resolution, resolvedBy: Schemas["PersonName"], { world }: FakeRequest) {
  Object.assign(found, resolution, { resolvedAt: now(), resolvedBy });
  if (resolution.status === "rejected") return;
  const approved: Schemas["KraalHealthVersion"] = {
    content: resolution.result ?? found.submitted,
    reviewedAt: now(),
    outcome: resolution.status === "adjusted" ? "adjusted" : "approved",
    reviewedBy: resolvedBy,
  };
  world.healthRecords = [...world.healthRecords.filter((one) => one.memberId !== found.memberId), { memberId: found.memberId, approved }];
}

/** `decide` says how it ends. In `overtaken`, somebody else has just approved it. */
const resolution =
  (decide: (body: unknown) => Resolution): Operation =>
  (request) => {
    const found = changeOf(request);
    if (request.scenario === "overtaken" && found.status === "submitted") {
      settle(found, { status: "approved" }, { name: "Nuria", surnames: "Pardo" }, request);
    }
    if (found.status !== "submitted") throw new FakeProblem(409, ALREADY_RESOLVED);
    const before = view(found, request);
    const { name, surnames } = FAKE_PEOPLE[request.persona];
    settle(found, decide(request.body), { name, surnames }, request);
    return ok({ ...view(found, request), current: before.current, changes: before.changes });
  };

const record: Operation = (request) => {
  const { persona, world, id: memberId } = request;
  const member = memberOf(world.members, memberId);
  if (!isReached(FAKE_PEOPLE[persona].reach.health, member.section)) throw new FakeProblem(403, "forbidden");
  const pending = world.healthChanges.find((one) => one.memberId === memberId && one.status === "submitted");
  return ok<Schemas["KraalHealthRecord"]>({
    memberId,
    approved: world.healthRecords.find((one) => one.memberId === memberId)?.approved,
    pendingChange: pending && { id: pending.id, submittedAt: pending.submittedAt },
    form: FAKE_HEALTH_FORM,
    accessRecorded: true,
  });
};

export const healthOperations: Operations = {
  "GET /v1/kraal/members/{id}/health": record,
  "GET /v1/kraal/health-form": () => ok(FAKE_HEALTH_FORM),
  "GET /v1/kraal/health-change-requests": inbox,
  "GET /v1/kraal/health-change-requests/{id}": change,
  "POST /v1/kraal/health-change-requests/{id}/approve": resolution(() => ({ status: "approved" })),
  "POST /v1/kraal/health-change-requests/{id}/adjust": resolution((body) => {
    const { content, familyMessage } = body as Schemas["HealthAdjustment"];
    return { status: "adjusted", result: content, familyMessage };
  }),
  "POST /v1/kraal/health-change-requests/{id}/reject": resolution((body) => ({ status: "rejected", ...(body as Schemas["HealthRejection"]) })),
};

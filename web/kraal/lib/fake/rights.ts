import type { Schemas } from "../api/client";
import { FakeProblem, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { today } from "./clock";
import { memberOf } from "./members";
import { FAKE_ACCOUNT_ID, FAKE_PEOPLE } from "./people";
import type { World } from "./world";

/** What the families ask about leaving and about their data, and the withdrawals handled. */
export interface FakeRights {
  requests: Schemas["RightsRequestDetail"][];
  /** The last day of whoever is leaving, by member. */
  lastDays: Record<string, string>;
}

export const rightsRequestId = (n: number) => `0193f1a0-0000-7000-8000-0000000f90${String(n).padStart(2, "0")}`;
const memberId = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${60 + n}`;
/** The colleagues who answered the closed ones. */
const named = (n: number, name: string, surnames: string): Schemas["NamedPerson"] => ({ personId: `0193f1a0-0000-7000-8000-0000000e1${String(n).padStart(3, "0")}`, name, surnames });
const PABLO = named(1, "Pablo", "Marín");
const MARTA = named(2, "Marta", "Ibáñez");
/** Somebody who has already left: not in the roster any more. */
const BRUNO = named(3, "Bruno", "Lara");
const LAST_DAY_OF_BRUNO = "2026-06-30";
const LAST_POSSIBLE_DAY = "2027-08-31";
const FIRST_DAY = "2026-09-01";

type Members = World["members"];
interface Sample {
  n: number;
  member: number;
  kind: Schemas["RightsRequestKind"];
  submittedAt: string;
  answerBy: string;
  status?: Schemas["RightsRequestStatus"];
  resolvedAt?: string;
  by?: Schemas["NamedPerson"];
  lastDay?: string;
  reason?: string;
  completedAt?: string;
}
const SAMPLES: readonly Sample[] = [
  { n: 1, member: 1, kind: "withdrawal", submittedAt: "2026-10-03T16:20:00Z", answerBy: "2026-11-03" },
  { n: 2, member: 0, kind: "erasure", submittedAt: "2026-10-09T16:20:00Z", answerBy: "2026-11-09" },
  { n: 4, member: 2, kind: "erasure", submittedAt: "2026-10-26T17:20:00Z", answerBy: "2026-11-26", status: "accepted", resolvedAt: "2026-11-04T18:10:00Z", by: PABLO, lastDay: "2026-11-15" },
  { n: 5, member: 4, kind: "withdrawal", submittedAt: "2026-10-01T16:20:00Z", answerBy: "2026-11-01", status: "completed", resolvedAt: "2026-10-05T18:42:00Z", by: MARTA, lastDay: "2026-10-31", completedAt: "2026-10-31T23:00:00Z" },
  { n: 6, member: 3, kind: "withdrawal", submittedAt: "2026-09-15T16:20:00Z", answerBy: "2026-10-15", status: "rejected", resolvedAt: "2026-09-18T16:03:00Z", by: PABLO, reason: "Lo hemos hablado: Vega se queda hasta Navidad." },
];

function sample(members: Members, { n, member: at, kind, submittedAt, answerBy, status = "submitted", resolvedAt, by, lastDay, reason, completedAt }: Sample): Schemas["RightsRequestDetail"] {
  const member = memberOf(members, memberId(at));
  const [first] = member.guardians;
  const submittedBy = { personId: first!.personId, name: first!.name, surnames: first!.surnames };
  return {
    request: { id: rightsRequestId(n), kind, status, member: { personId: member.id, name: member.name, surnames: member.surnames }, section: member.section, submittedAt, submittedBy, answerBy, overdue: false, resolvedAt },
    inGroup: completedAt === undefined,
    lastDay,
    reason,
    guardians: member.guardians.map(({ personId, name, surnames, relationship }) => ({ person: { personId, name, surnames }, relationship, asked: personId === submittedBy.personId })),
    history: [
      { status: "submitted", at: submittedAt, by: submittedBy },
      ...(resolvedAt ? [{ status: status === "completed" ? "accepted" : status, at: resolvedAt, by } as const] : []),
      ...(completedAt ? [{ status: "completed", at: completedAt } as const] : []),
    ],
  };
}
const brunos = (): Schemas["RightsRequestDetail"] => {
  const submittedBy = named(4, "Elisa", "Lara");
  const submittedAt = "2026-11-02T17:20:00Z";
  return {
    request: { id: rightsRequestId(3), kind: "erasure", status: "submitted", member: BRUNO, submittedAt, submittedBy, answerBy: "2026-12-02", overdue: false },
    inGroup: false,
    guardians: [{ person: submittedBy, relationship: "mother", asked: true }],
    history: [{ status: "submitted", at: submittedAt, by: submittedBy }],
  };
};

export const fakeRights = (members: Members): FakeRights => ({
  requests: [...SAMPLES.slice(0, 2).map((one) => sample(members, one)), brunos(), ...SAMPLES.slice(2).map((one) => sample(members, one))],
  lastDays: { [memberId(2)]: "2026-11-15", [memberId(4)]: "2026-10-31" },
});

function rightsOf({ persona, world }: FakeRequest): FakeRights {
  if (!FAKE_PEOPLE[persona].reach.families) throw new FakeProblem(403, "forbidden");
  return world.rights;
}
const withTerm = (detail: Schemas["RightsRequestDetail"]): Schemas["RightsRequestDetail"] => ({
  ...detail,
  request: { ...detail.request, overdue: detail.request.status === "submitted" && detail.request.answerBy < today() },
});
export const openRights = ({ persona, world }: FakeRequest) => (FAKE_PEOPLE[persona].reach.families ? world.rights.requests.filter(({ request }) => request.status === "submitted") : []);

const list: Operation = (request) => {
  const { requests } = rightsOf(request);
  const isClosed = request.query.get("status") === "closed";
  const all = requests.map((one) => withTerm(one).request).filter(({ status }) => (status !== "submitted") === isClosed);
  all.sort((a, b) => (isClosed ? (b.resolvedAt ?? "").localeCompare(a.resolvedAt ?? "") : a.answerBy.localeCompare(b.answerBy)));
  const before = request.query.get("before");
  return ok<Schemas["RightsRequests"]>({ requests: before ? all.slice(all.findIndex(({ id }) => id === before) + 1) : all, hasMore: false });
};

function detailOf(request: FakeRequest) {
  const found = rightsOf(request).requests.find((one) => one.request.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}
const detail: Operation = (request) => ok(withTerm(detailOf(request)));

function settle(found: Schemas["RightsRequestDetail"], status: "accepted" | "rejected" | "cancelled", by: Schemas["NamedPerson"], more: Partial<Schemas["RightsRequestDetail"]> = {}) {
  Object.assign(found, more);
  Object.assign(found.request, { status, resolvedAt: now() });
  found.history.push({ status, at: now(), by });
  return ok(withTerm(found));
}
/** One still to be answered. In `overtaken`, the family has just taken it back. */
function toAnswer(request: FakeRequest) {
  const found = detailOf(request);
  if (request.scenario === "overtaken" && found.request.status === "submitted") settle(found, "cancelled", found.request.submittedBy!);
  if (found.request.status !== "submitted") throw new FakeProblem(409, "rights-request-closed");
  return found;
}
const me = ({ persona }: FakeRequest): Schemas["NamedPerson"] => ({ personId: FAKE_ACCOUNT_ID, name: FAKE_PEOPLE[persona].name, surnames: FAKE_PEOPLE[persona].surnames });

const isPossible = (day: string | undefined): day is string => day !== undefined && day >= FIRST_DAY && day <= LAST_POSSIBLE_DAY;

const accept: Operation = (request) => {
  const found = toAnswer(request);
  if (!found.inGroup) return settle(found, "accepted", me(request));
  const { lastDays } = request.world.rights;
  const id = found.request.member!.personId;
  const lastDay = lastDays[id] ?? (request.body as Schemas["AcceptRightsRequest"]).lastDay;
  if (!isPossible(lastDay)) throw new FakeProblem(400, "invalid-data", { fields: ["lastDay"] });
  lastDays[id] = lastDay;
  return settle(found, "accepted", me(request), { lastDay });
};
const reject: Operation = (request) => settle(toAnswer(request), "rejected", me(request), { reason: (request.body as Schemas["RejectRightsRequest"]).reason });

/** Whoever is in the roster, or Bruno, who has already left. */
function memberFor(request: FakeRequest) {
  const { lastDays } = rightsOf(request);
  if (request.id === BRUNO.personId) return { lastDay: LAST_DAY_OF_BRUNO, section: undefined };
  const found = request.world.members.find(({ id }) => id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return { lastDay: lastDays[found.id], section: found.section };
}

const summary: Operation = (request) => {
  const { lastDay: handled, section } = memberFor(request);
  const lastDay = handled ?? request.query.get("lastDay") ?? today();
  const years = (end: string, count: number) => `${Number(end.slice(0, 4)) + count}${end.slice(4)}`;
  const roundEnd = lastDay > "2026-08-31" ? "2027-08-31" : "2026-08-31";
  const keep = (category: Schemas["KeptData"]["category"], onErasure: Schemas["KeptData"]["onErasure"]): Schemas["KeptData"] => ({
    category, onErasure, until: category === "payments" ? years(lastDay, 6) : years(roundEnd, 5),
  });
  const isLucia = request.id === memberId(0);
  return ok<Schemas["WithdrawalSummary"]>({
    memberId: request.id,
    section,
    lastDay,
    firstPossibleDay: section && FIRST_DAY,
    lastPossibleDay: section && LAST_POSSIBLE_DAY,
    alreadyWithdrawn: handled !== undefined,
    // Leaving later leaves less behind.
    closes: { payments: isLucia ? 2 : 0, signups: isLucia && lastDay < "2026-12-01" ? 1 : 0, openRequests: isLucia ? 1 : 0, kraalAccess: section ? 4 : 0 },
    keeps: [keep("profile", "erase"), keep("documents", "erase"), keep("health", "erase"), keep("signatures", "keep"), keep("payments", "keep"), keep("activities", "erase"), keep("audit", "keep")],
    draft: true,
  });
};

const withdraw: Operation = (request) => {
  const { lastDay: handled, section } = memberFor(request);
  const { id, lastDay } = request.body as Schemas["NewWithdrawal"];
  if (handled !== undefined || request.scenario === "overtaken") throw new FakeProblem(409, "member-withdrawn");
  if (!isPossible(lastDay)) throw new FakeProblem(400, "invalid-data", { fields: ["lastDay"] });
  request.world.rights.lastDays[request.id] = lastDay;
  return ok<Schemas["MemberWithdrawal"]>({ id, memberId: request.id, lastDay, effective: lastDay < today(), section: section!, registeredAt: now(), registeredBy: me(request) });
};

export const rightsOperations: Operations = {
  "GET /v1/kraal/rights-requests": list,
  "GET /v1/kraal/rights-requests/{id}": detail,
  "POST /v1/kraal/rights-requests/{id}/accept": accept,
  "POST /v1/kraal/rights-requests/{id}/reject": reject,
  "GET /v1/kraal/members/{id}/withdrawal-summary": summary,
  "POST /v1/kraal/members/{id}/withdrawal": withdraw,
};

import type { Schemas } from "../api/client";
import { activityOperations } from "./activities";
import { attachmentOf, communicationOperations } from "./communication";
import { dataChangeOperations, dataChangesOf } from "./data-changes";
import { documentTypeOperations } from "./document-types";
import { mailboxOperations } from "./group-email";
import { healthChangesOf, healthOperations } from "./health";
import { familyOperations, linkRequestsOf } from "./families";
import { samplePdf, samplePicture } from "./files";
import { FAKE_ACCOUNT_ID, FAKE_COLLEAGUE_ID, FAKE_GROUP, FAKE_OTHER_GROUP, FAKE_PEOPLE } from "./people";
import { memberDocumentOperations } from "./member-documents";
import { memberOperations } from "./members";
import { FakeProblem, isReached, now, ok, type FakeAnswer, type FakeRequest, type Operation, type Operations } from "./operation";
import { orderOperations } from "./orders";
import { paymentOperations, proofFileOf, proofsWaiting } from "./payments";
import { periodOperations } from "./periods";
import { openRights, rightsOperations } from "./rights";
import { notContinuing, roundOperations } from "./rounds";
import { settingsOperations } from "./settings";
import type { Scenario } from "./simulation";

/** What the fake server answers. Typed with the contract, so a field that is not in it does not compile. */

// ---- Session and account

const isClosed = (scenario: Scenario) => scenario === "signed-out" || scenario === "session-ended";

const session: Operation = ({ scenario, world }) => {
  if (isClosed(scenario)) {
    return { body: { stage: "anonymous", ended: scenario === "session-ended" || undefined } satisfies Schemas["SessionState"] };
  }
  const { returnTo } = world;
  world.returnTo = undefined;
  return ok<Schemas["SessionState"]>({ stage: "signed-in", returnTo });
};

/** There is no provider here: the way in goes straight to where it sends people back to. */
const signIn: Operation = ({ body, world, origin }) => {
  world.returnTo = (body as Schemas["SignInStart"]).returnTo;
  return { body: { authorizationUrl: `${origin}/entrando` } satisfies Schemas["SignInRedirect"], scenario: "normal" };
};

const signOut: Operation = () => ({ status: 204, scenario: "signed-out" });

const account: Operation = ({ persona }) => {
  const { name, surnames, email } = FAKE_PEOPLE[persona];
  return ok<Schemas["Account"]>({
    id: FAKE_ACCOUNT_ID,
    email,
    name,
    surnames,
    language: "es-ES",
    dataComplete: true,
    terms: { version: "BORRADOR-1", acceptedAt: "2026-09-10T18:00:00Z" },
    version: 1,
  });
};

const contexts: Operation = ({ scenario, world }) => {
  const isFamily = scenario === "family-account";
  const groups = scenario === "several-groups" ? [FAKE_GROUP, FAKE_OTHER_GROUP] : [FAKE_GROUP];
  return ok<Schemas["Contexts"]>({
    activeGroupId: world.activeGroupId,
    secondFactorActive: scenario !== "no-second-factor" && !isFamily,
    contexts: groups.map(({ id, name }) => ({ groupId: id, groupName: name, family: isFamily, kraal: !isFamily })),
  });
};

const chooseGroup: Operation = (request) => {
  request.world.activeGroupId = (request.body as Schemas["ContextChange"]).groupId;
  return contexts(request);
};

// ---- What a position reaches

const enrollmentsOf = ({ persona, world }: FakeRequest) =>
  world.enrollments.filter((one) => isReached(FAKE_PEOPLE[persona].reach.enrollments, one.section));

const reviewsOf = ({ persona, world }: FakeRequest) =>
  world.reviews.filter(({ summary }) => isReached(FAKE_PEOPLE[persona].reach[summary.documentType.category], summary.member.section));

const workspace: Operation = ({ persona, scenario, world }) => {
  const { roles, destinations } = FAKE_PEOPLE[persona];
  const { id, name, timeZone, round } = world.activeGroupId === FAKE_OTHER_GROUP.id ? FAKE_OTHER_GROUP : FAKE_GROUP;
  return ok<Schemas["KraalWorkspace"]>({
    group: { id, name, timeZone },
    round,
    roles: [...roles],
    destinations: scenario === "no-destinations" ? [] : [...destinations],
  });
};

const summary: Operation = (request) => {
  const { reach } = FAKE_PEOPLE[request.persona];
  const area = (key: string, moments: (string | undefined)[]): Schemas["SummaryArea"] => ({
    key,
    count: moments.length,
    oldestSince: moments.filter((moment) => moment !== undefined).sort()[0] ?? null,
    inbox: { name: key, filter: {} },
  });
  const waiting = (status: Schemas["EnrollmentStatus"]) => enrollmentsOf(request).filter((one) => one.status === status);
  return ok<Schemas["KraalSummary"]>({
    areas: [
      ...(reach.enrollments
        ? [
            area("enrollments", waiting("submitted").map((one) => one.submittedAt)),
            area("waitlist", waiting("waitlisted").map((one) => one.waitlistedSince)),
          ]
        : []),
      ...(reach.medical || reach.administrative
        ? [area("documents", reviewsOf(request).filter((r) => r.summary.status === "submitted").map((r) => r.summary.submittedAt))]
        : []),
      ...(reach.health
        ? [area("health", healthChangesOf(request).filter((one) => one.status === "submitted").map((one) => one.submittedAt))]
        : []),
      ...(reach.dataChanges
        ? [area("data-changes", dataChangesOf(request).filter((one) => one.status === "submitted").map((one) => one.submittedAt))]
        : []),
      ...(reach.families ? [area("link-requests", linkRequestsOf(request).map((one) => one.createdAt))] : []),
      ...(reach.families ? [area("rights-requests", openRights(request).map(({ request: one }) => one.submittedAt))] : []),
      ...(reach.payments ? [area("payments", proofsWaiting(request))] : []),
      ...(reach.rounds || reach.families ? [notContinuing(request)] : []),
    ],
    complete: true,
    unavailable: [],
    generatedAt: now(),
  });
};

// ---- Applications

const enrollmentInbox: Operation = (request) => {
  const status = request.query.get("status");
  const { reach } = FAKE_PEOPLE[request.persona];
  if (!reach.enrollments) throw new FakeProblem(403, "forbidden");
  return ok<Schemas["EnrollmentInbox"]>({
    sections: request.world.occupancy.filter(({ section }) => isReached(reach.enrollments, section)),
    enrollments: enrollmentsOf(request)
      .filter((one) => !status || one.status === status)
      .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""))
      .map(({ id, status, forWhom, name, surnames, birthDate, ageInRound, section, submittedAt, waitlistedSince, notices }) => ({
        id, status, forWhom, name, surnames, birthDate, ageInRound, section, submittedAt, waitlistedSince, notices,
      })),
  });
};

function enrollmentOf(request: FakeRequest) {
  const found = enrollmentsOf(request).find((one) => one.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}

const enrollment: Operation = (request) => ok(enrollmentOf(request));

/** An application that can still be decided. In `overtaken`, somebody else has just admitted it. */
function undecidedEnrollment(request: FakeRequest) {
  const found = enrollmentOf(request);
  if (request.scenario === "overtaken" && found.decidedAt === undefined) {
    Object.assign(found, { status: "admitted", decidedAt: now(), version: found.version + 1 });
  }
  if (found.status !== "submitted" && found.status !== "waitlisted") {
    throw new FakeProblem(409, "enrollment-already-decided", { enrollmentStatus: found.status });
  }
  return found;
}

const admit: Operation = (request) => {
  const found = undecidedEnrollment(request);
  const { sectionId, confirmOverCapacity } = request.body as Schemas["Admission"];
  const place = request.world.occupancy.find(({ section }) => section.id === (sectionId ?? found.section?.id));
  if (!place) throw new FakeProblem(409, "no-section");
  if (place.capacity !== undefined && place.taken >= place.capacity && !confirmOverCapacity) {
    throw new FakeProblem(409, "section-full", { taken: place.taken, capacity: place.capacity });
  }
  place.taken += 1;
  return ok(Object.assign(found, { status: "admitted", section: place.section, decidedAt: now(), version: found.version + 1 }));
};

const waitlist: Operation = (request) => {
  const found = undecidedEnrollment(request);
  if (found.status !== "submitted") throw new FakeProblem(409, "transition-not-allowed");
  return ok(Object.assign(found, { status: "waitlisted", waitlistedSince: now(), version: found.version + 1 }));
};

const rejectEnrollment: Operation = (request) =>
  ok(Object.assign(undecidedEnrollment(request), request.body, { status: "rejected", decidedAt: now() }));

// ---- Documents

const reviewInbox: Operation = (request) => {
  const { reach } = FAKE_PEOPLE[request.persona];
  if (!reach.medical && !reach.administrative) throw new FakeProblem(403, "forbidden");
  const status = request.query.get("status") ?? "submitted";
  return ok<Schemas["ChangeRequestInbox"]>({
    changeRequests: reviewsOf(request).map((one) => one.summary).filter((one) => one.status === status),
  });
};

function reviewOf(request: FakeRequest) {
  const found = reviewsOf(request).find((one) => one.summary.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}

const review: Operation = (request) => ok(reviewOf(request));

type Resolution = Pick<Schemas["KraalChangeRequest"], "status" | "result" | "familyMessage">;

function resolve(found: Schemas["ChangeRequestReview"], resolution: Resolution, resolvedBy: string) {
  Object.assign(found.request, resolution, { resolvedAt: now(), resolvedBy });
  found.summary.status = resolution.status;
  found.version += 1;
}

/** `decide` says how it ends. In `overtaken`, somebody else has just approved it. */
const resolution =
  (decide: (found: Schemas["ChangeRequestReview"], body: unknown) => Resolution): Operation =>
  (request) => {
    const found = reviewOf(request);
    if (request.scenario === "overtaken" && found.summary.status === "submitted") {
      resolve(found, { status: "approved" }, FAKE_COLLEAGUE_ID);
    }
    if (found.summary.status !== "submitted") throw new FakeProblem(409, "change-request-already-resolved");
    resolve(found, decide(found, request.body), FAKE_ACCOUNT_ID);
    return ok(found);
  };

const approve = resolution(() => ({ status: "approved" }));
const reject = resolution((_, body) => ({ status: "rejected", ...(body as Schemas["ChangeRequestRejection"]) }));
const adjust = resolution(({ request: { submitted } }, body) => {
  const { fileIds, expiresOn, familyMessage } = body as Schemas["ChangeRequestAdjustment"];
  const files = submitted.files.filter((file) => fileIds.includes(file.id));
  return { status: "adjusted", result: { files, expiresOn: expiresOn ?? submitted.expiresOn }, familyMessage };
});

const fileOf = (request: FakeRequest, id: string) =>
  reviewsOf(request)
    .flatMap((one) => [...one.request.submitted.files, ...(one.current?.content.files ?? [])])
    .find((file) => file.id === id);

const fileLink: Operation = (request) => {
  if (!fileOf(request, request.id)) throw new FakeProblem(404, "not-found");
  return ok<Schemas["FileLink"]>({
    url: `${request.origin}/v1/files/content?token=${request.id}`,
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
  });
};

const fileContent: Operation = (request) => {
  const token = request.query.get("token") ?? "";
  const file = fileOf(request, token) ?? proofFileOf(request, token) ?? attachmentOf(request, token);
  if (!file) throw new FakeProblem(403, "link-expired");
  const isPdf = file.mimeType === "application/pdf";
  return { bytes: isPdf ? samplePdf() : samplePicture(), type: isPdf ? file.mimeType : "image/png" };
};

// ---- The table

const OPERATIONS: Operations = {
  "GET /v1/session": session,
  "POST /v1/session/sign-in": signIn,
  "DELETE /v1/session": signOut,
  "PUT /v1/session/context": chooseGroup,
  "GET /v1/accounts/me": account,
  "GET /v1/accounts/me/contexts": contexts,
  "DELETE /v1/accounts/me/sessions": signOut,
  "GET /v1/kraal/workspace": workspace,
  "GET /v1/kraal/summary": summary,
  "GET /v1/kraal/enrollments": enrollmentInbox,
  "GET /v1/kraal/enrollments/{id}": enrollment,
  "POST /v1/kraal/enrollments/{id}/admit": admit,
  "POST /v1/kraal/enrollments/{id}/waitlist": waitlist,
  "POST /v1/kraal/enrollments/{id}/reject": rejectEnrollment,
  "GET /v1/kraal/change-requests": reviewInbox,
  "GET /v1/kraal/change-requests/{id}": review,
  "POST /v1/kraal/change-requests/{id}/approve": approve,
  "POST /v1/kraal/change-requests/{id}/adjust": adjust,
  "POST /v1/kraal/change-requests/{id}/reject": reject,
  "GET /v1/kraal/files/{id}/link": fileLink,
  "GET /v1/files/content": fileContent,
  ...documentTypeOperations,
  ...memberOperations,
  ...memberDocumentOperations,
  ...healthOperations,
  ...dataChangeOperations,
  ...periodOperations,
  ...familyOperations,
  ...settingsOperations,
  ...activityOperations,
  ...paymentOperations,
  ...orderOperations,
  ...rightsOperations,
  ...communicationOperations,
  ...mailboxOperations,
  ...roundOperations,
};

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;
/** What can be asked with no session, as in the real server. */
const OPEN = /^\/v1\/(session|files\/content)/;

export function answer(method: string, path: string, request: Omit<FakeRequest, "id" | "subId">): FakeAnswer {
  const { scenario } = request;
  if (scenario === "error") throw new FakeProblem(500, "internal-error");
  if (isClosed(scenario) && !OPEN.test(path)) {
    throw new FakeProblem(401, scenario === "session-ended" ? "session-closed" : "unauthenticated");
  }
  if (path.startsWith("/v1/kraal/") && (scenario === "no-second-factor" || scenario === "family-account")) {
    throw new FakeProblem(403, "second-factor-required");
  }
  const operation = OPERATIONS[`${method} ${path.replace(UUID, "{id}")}`];
  if (!operation) throw new FakeProblem(404, "not-found");
  const [id = "", subId = ""] = path.match(UUID) ?? [];
  return operation({ ...request, id, subId });
}

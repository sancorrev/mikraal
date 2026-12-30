import type { Schemas } from "../api/client";
import type { FakeDocumentType } from "./document-types";
import { IMAGE_RIGHTS } from "./document-types";
import { HEALTH_CARD, IDENTITY } from "./documents";
import { membersOf, type FakeMember } from "./members";
import { FakeProblem, isReached, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_PEOPLE } from "./people";
import type { World } from "./world";

type MemberDocument = Schemas["MemberDocument"];
type Signature = Schemas["KraalSignature"];

/** What there is of a document of somebody. Without it, nothing has been delivered or signed. */
export interface FakeMemberDocument {
  memberId: string;
  typeId: string;
  status: MemberDocument["status"];
  requested?: true;
  openRequestId?: string;
  expiresOn?: string;
  signature?: Signature;
}

const member = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${n}`;
const request = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${String(n).padStart(2, "0")}`;
const signature = (n: number, name: string, surnames: string, part: Partial<Signature> = {}): Signature => ({
  id: `0193f1a0-0000-7000-8000-0000000f1${String(n).padStart(3, "0")}`,
  answer: "yes",
  capacity: "guardian",
  signedBy: { name, surnames },
  signedAt: "2026-10-03T16:20:00Z",
  textVersion: 2,
  language: "es-ES",
  ...part,
});

/** One of each: with a delivery that waits, with nothing, somebody whose family says «No», and an adult who signs. */
export const fakeMemberDocuments = (): FakeMemberDocument[] => [
  { memberId: member(60), typeId: HEALTH_CARD.id, status: "in-review", openRequestId: request(1), expiresOn: "2026-11-20" },
  { memberId: member(60), typeId: IMAGE_RIGHTS.id, status: "up-to-date", signature: signature(1, "Ana", "Campos") },
  { memberId: member(61), typeId: IDENTITY.id, status: "in-review", openRequestId: request(2) },
  { memberId: member(62), typeId: HEALTH_CARD.id, status: "in-review", openRequestId: request(3) },
  { memberId: member(62), typeId: IMAGE_RIGHTS.id, status: "up-to-date", signature: signature(3, "Paula", "Mena") },
  { memberId: member(64), typeId: HEALTH_CARD.id, status: "up-to-date", expiresOn: "2029-05-30" },
  { memberId: member(64), typeId: IMAGE_RIGHTS.id, status: "up-to-date", signature: signature(5, "Clara", "Sanz", { answer: "no" }) },
  { memberId: member(65), typeId: HEALTH_CARD.id, status: "up-to-date", expiresOn: "2030-02-28" },
  { memberId: member(65), typeId: IMAGE_RIGHTS.id, status: "up-to-date", signature: signature(6, "Sofía", "Navarro Gil", { capacity: "holder" }) },
];

/** Whether this position reviews a type for somebody of that section, as the contract says. */
function reviews({ persona }: FakeRequest, { category, reviewer }: Pick<FakeDocumentType, "category" | "reviewer">, section: FakeMember["section"]) {
  const { roles, reach } = FAKE_PEOPLE[persona];
  if (roles.some(({ role }) => role === "group_coordinator")) return true;
  if (reviewer === "section_coordinator") return isReached(category === "medical" ? reach.medical : reach.enrollments, section);
  return roles.some(({ role }) => role === reviewer);
}

const applies = ({ appliesTo: { allSections, sectionIds = [] } }: FakeDocumentType, section: FakeMember["section"]) =>
  allSections || (section !== undefined && sectionIds.includes(section.id));

type Person = Pick<FakeMember, "id" | "section">;

/** The documents that ask something of somebody. One to be signed without a text is not there for anybody. */
function documentsOf({ documentTypes, memberDocuments }: World, { id, section }: Person) {
  return documentTypes.flatMap((type) => {
    const own = memberDocuments.find(({ memberId, typeId }) => memberId === id && typeId === type.id);
    const isHidden = type.archived || (type.documentClass === "read-and-sign" && type.texts.length === 0);
    if (isHidden || (!applies(type, section) && !own?.requested)) return [];
    const { status = "missing", requested = false, signature } = own ?? {};
    return [{ type, own, status, requested, signature, counts: type.mandatory || requested }];
  });
}

const isSettled = (status: MemberDocument["status"]) => status === "up-to-date" || status === "expiring-soon";

export function rosterDocuments(world: World, person: Person): Pick<Schemas["RosterMember"], "pendingDocuments" | "refusedConsents"> {
  const all = documentsOf(world, person);
  return {
    pendingDocuments: all.filter(({ counts, status }) => counts && !isSettled(status)).length,
    refusedConsents: all.filter(({ signature }) => signature?.answer === "no").map(({ type: { id, name } }) => ({ documentTypeId: id, name })),
  };
}

const list: Operation = (asked) => {
  const person = membersOf(asked).find(({ id }) => id === asked.id);
  if (!person) throw new FakeProblem(404, "not-found");
  const all = documentsOf(asked.world, person);
  const counted = all.filter(({ counts }) => counts);
  return ok<Schemas["MemberDocuments"]>({
    memberId: person.id,
    upToDate: counted.filter(({ status }) => isSettled(status)).length,
    total: counted.length,
    documents: all.map(({ type, own, status, requested, signature, counts }) => {
      const isReviewer = reviews(asked, type, person.section);
      return {
        documentType: { id: type.id, name: type.name, category: type.category, mandatory: type.mandatory },
        status,
        requested,
        counts,
        pendingReview: own?.openRequestId !== undefined,
        openRequestId: isReviewer ? own?.openRequestId : undefined,
        current: isReviewer && own?.expiresOn ? { files: [], expiresOn: own.expiresOn } : undefined,
        signature,
      };
    }),
  });
};

/** Missing, expired or about to, and with nothing under review: it makes sense to ask for it. */
const isNeeded = (own: FakeMemberDocument | undefined) =>
  !own || (own.openRequestId === undefined && own.status !== "up-to-date" && own.status !== "in-review");

/** Who of them needs a document, and who has it already. */
function byNeed({ memberDocuments }: World, typeId: string, memberIds: readonly string[]) {
  const needs = (memberId: string) => isNeeded(memberDocuments.find((one) => one.memberId === memberId && one.typeId === typeId));
  return { memberIds: memberIds.filter(needs), settledMemberIds: memberIds.filter((id) => !needs(id)) };
}

const options: Operation = (asked) => {
  const { memberIds } = asked.body as Schemas["DocumentRequestTargets"];
  const people = membersOf(asked).filter(({ id }) => memberIds.includes(id));
  if (people.length !== memberIds.length) throw new FakeProblem(404, "not-found");
  const canBeAsked = (type: FakeDocumentType) =>
    !type.archived &&
    (type.documentClass !== "read-and-sign" || (type.texts.length > 0 && people.every(({ section }) => applies(type, section)))) &&
    people.every(({ section }) => reviews(asked, type, section));
  return ok<Schemas["DocumentRequestOptions"]>({
    options: asked.world.documentTypes
      .filter(canBeAsked)
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
      .map(({ id, name, documentClass }) => ({ documentTypeId: id, name, documentClass, ...byNeed(asked.world, id, memberIds) })),
  });
};

/** All or nothing, as the real one, but whoever has it already. In `overtaken`, somebody has left the section meanwhile. */
const ask: Operation = (asked) => {
  const { id, documentTypeId, memberIds } = asked.body as Schemas["NewDocumentRequest"];
  const { documentTypes, memberDocuments } = asked.world;
  const type = documentTypes.find((one) => one.id === documentTypeId);
  if (!type) throw new FakeProblem(404, "not-found");
  if (type.archived) throw new FakeProblem(409, "document-type-archived");
  const people = membersOf(asked).filter((one) => memberIds.includes(one.id) && reviews(asked, type, one.section));
  if (people.length !== memberIds.length || asked.scenario === "overtaken") throw new FakeProblem(404, "not-found");
  const reached = byNeed(asked.world, documentTypeId, memberIds);
  for (const memberId of reached.memberIds) {
    const own = memberDocuments.find((one) => one.memberId === memberId && one.typeId === documentTypeId);
    if (own) own.requested = true;
    else memberDocuments.push({ memberId, typeId: documentTypeId, status: "missing", requested: true });
  }
  return ok<Schemas["DocumentRequest"]>({ id, documentTypeId, ...reached, requestedAt: now() });
};

const COPY = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF";
const copy: Operation = (asked) => {
  const reachable = new Set(membersOf(asked).map(({ id }) => id));
  const found = asked.world.memberDocuments.some(({ memberId, signature }) => signature?.id === asked.id && reachable.has(memberId));
  if (!found) throw new FakeProblem(404, "not-found");
  return { bytes: new TextEncoder().encode(COPY), type: "application/pdf" };
};

export const memberDocumentOperations: Operations = {
  "GET /v1/kraal/members/{id}/documents": list,
  "POST /v1/kraal/document-requests": ask,
  "POST /v1/kraal/document-requests/options": options,
  "GET /v1/kraal/signatures/{id}/copy": copy,
};

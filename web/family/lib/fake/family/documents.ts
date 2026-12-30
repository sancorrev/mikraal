import type { DocumentCount } from "../../children/types";
import type { ChangeRequest, DocumentFile, DocumentOverview, FamilyDocument, FamilyDocumentDetail, FamilyDocumentType, FileUpload } from "../../documents/types";
import { Problem } from "../server";
import { childWith, holderOf, personWith, worldOf } from "./state";
import type { FakeChild, World } from "./worlds";

/** The fake documents of package 05: the state is computed from the requests, as in the backend. */
const DAY = 86_400_000;
const MAX_BYTES = 10 * 1024 * 1024;
const MIME = ["application/pdf", "image/jpeg", "image/png"];

const requestsOf = (w: World, memberId: string, typeId: string) =>
  w.requests.filter((r) => r.memberId === memberId && r.documentTypeId === typeId).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

export function documentOf(w: World, child: FakeChild, type: FamilyDocumentType): FamilyDocument {
  const requests = requestsOf(w, child.id, type.id);
  const signature = w.signatures.filter((s) => s.memberId === child.id && s.documentTypeId === type.id).at(-1);
  const current = requests.find((r) => r.status === "approved" || r.status === "adjusted");
  const openRequest = requests.find((r) => r.status === "submitted");
  const [last] = requests;
  const expiresOn = current?.result?.expiresOn;
  const left = expiresOn ? (Date.parse(expiresOn) - Date.parse(w.today)) / DAY : Infinity;
  const status = signature
    ? "up-to-date"
    : current
      ? left <= 0 ? "expired" : left <= 30 ? "expiring-soon" : "up-to-date"
      : openRequest ? "in-review" : "missing";
  return {
    type,
    status,
    actionNeeded: (status === "missing" || status === "expired") && !openRequest && type.mandatory,
    requested: false,
    counts: type.mandatory,
    ...(expiresOn ? { expiresOn } : {}),
    ...(openRequest ? { openRequest } : {}),
    ...(last?.status === "rejected" ? { lastRejected: last } : {}),
    ...(signature ? { signature } : {}),
  };
}

const documentsOf = (w: World, person: FakeChild) => w.types.map((t) => documentOf(w, person, t));
const isUpToDate = (d: FamilyDocument) => d.counts && ["up-to-date", "expiring-soon"].includes(d.status);

/** The `documents` of listMyChildren. */
export function countOf(w: World, child: FakeChild): DocumentCount {
  const documents = documentsOf(w, child);
  const mine = (d: FamilyDocument) => child.myRights.includes(d.type.documentClass === "read-and-sign" ? "sign" : "documents");
  return {
    upToDate: documents.filter(isUpToDate).length,
    total: documents.filter((d) => d.counts).length,
    yours: documents.filter((d) => (d.actionNeeded || d.lastRejected) && mine(d)).length,
  };
}

function overviewOf(w: World, person: FakeChild): DocumentOverview {
  if (w.failing.includes("documents")) throw new Problem(503, "unavailable");
  const documents = documentsOf(w, person).sort((a, b) => Number(b.actionNeeded) - Number(a.actionNeeded));
  return { memberId: person.id, upToDate: documents.filter(isUpToDate).length, total: documents.filter((d) => d.counts).length, documents };
}

/** listChildDocuments */
export function overview(sessionId: string | undefined, memberId: string): DocumentOverview {
  const w = worldOf(sessionId);
  return overviewOf(w, childWith(w, memberId, "view", "documents"));
}

/** listMyDocuments */
export function myOverview(sessionId: string | undefined): DocumentOverview {
  const w = worldOf(sessionId);
  return overviewOf(w, holderOf(w));
}

function detailOf(w: World, person: FakeChild, typeId: string): FamilyDocumentDetail {
  const type = w.types.find((t) => t.id === typeId);
  if (!type) throw new Problem(404, "not-found");
  const history = requestsOf(w, person.id, typeId);
  const current = history.find((r) => r.status === "approved");
  const medical = type.category === "medical";
  return {
    document: documentOf(w, person, type),
    reviewer: medical ? "section_coordinator" : "secretary",
    visibleTo: medical ? ["section_coordinator", "group_coordinator"] : ["section_coordinator", "secretary", "group_coordinator"],
    ...(current?.result && current.resolvedAt ? { current: { content: current.result, approvedAt: current.resolvedAt, outcome: "approved" as const } } : {}),
    history,
    ...(type.documentClass === "read-and-sign" ? { signatures: w.signatures.filter((s) => s.memberId === person.id && s.documentTypeId === typeId).reverse() } : {}),
  };
}

/** viewChildDocument */
export function detail(sessionId: string | undefined, memberId: string, typeId: string): FamilyDocumentDetail {
  const w = worldOf(sessionId);
  return detailOf(w, childWith(w, memberId, "view", "documents"), typeId);
}

/** viewMyDocument */
export function myDetail(sessionId: string | undefined, typeId: string): FamilyDocumentDetail {
  const w = worldOf(sessionId);
  return detailOf(w, holderOf(w), typeId);
}

const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/** startFileUpload */
export function startUpload(sessionId: string | undefined, body: Record<string, unknown>, origin: string): FileUpload {
  const w = worldOf(sessionId);
  const { id, memberId, documentTypeId, mimeType, size, name } = body;
  if (!isText(id) || !isText(memberId) || !isText(documentTypeId) || !isText(mimeType) || !isText(name) || typeof size !== "number") throw new Problem(400, "invalid-data");
  personWith(w, memberId, "documents");
  if (!MIME.includes(mimeType)) throw new Problem(415, "file-type-not-allowed");
  if (size > MAX_BYTES) throw new Problem(413, "file-too-large");
  w.uploads.set(id, { memberId, typeId: documentTypeId, file: { id, name, mimeType: mimeType as DocumentFile["mimeType"], size }, stored: false });
  return { id, uploadUrl: `${origin}/fake/storage/${id}`, method: "PUT", headers: { "Content-Type": mimeType }, expiresAt: new Date(Date.now() + 600_000).toISOString() };
}

/** The file store: only whether it arrived. */
export function store(sessionId: string | undefined, fileId: string, size: number) {
  const w = worldOf(sessionId);
  const proof = w.proofUploads.get(fileId);
  if (proof && size === proof.size) {
    proof.stored = true;
    return;
  }
  const upload = w.uploads.get(fileId);
  if (!upload || size !== upload.file.size) throw new Problem(403, "link-expired");
  upload.stored = true;
}

/** submitChangeRequest */
export function submit(sessionId: string | undefined, body: Record<string, unknown>): ChangeRequest {
  const w = worldOf(sessionId);
  const { id, memberId, documentTypeId, fileIds, expiresOn } = body;
  if (!isText(id) || !isText(memberId) || !Array.isArray(fileIds) || fileIds.length === 0 || fileIds.length > 10) throw new Problem(400, "invalid-data");
  personWith(w, memberId, "documents");
  const repeated = w.requests.find((r) => r.id === id);
  if (repeated) return repeated;
  const type = w.types.find((t) => t.id === documentTypeId);
  if (!type) throw new Problem(404, "not-found");
  if ((type.validity === "expiry-date") !== isText(expiresOn)) throw new Problem(400, "expiry-date-required");
  if (isText(expiresOn) && expiresOn <= w.today) throw new Problem(400, "document-already-expired");
  const files = fileIds.map((f) => w.uploads.get(f as string));
  if (files.some((f) => !f?.stored)) throw new Problem(409, "file-not-uploaded");
  const now = new Date().toISOString();
  for (const r of requestsOf(w, memberId, type.id)) if (r.status === "submitted") Object.assign(r, { status: "withdrawn", resolvedAt: now });
  const request: ChangeRequest = {
    id, memberId, documentTypeId: type.id, status: "submitted", submittedAt: now,
    submitted: { files: files.map((f) => f!.file), ...(isText(expiresOn) ? { expiresOn } : {}) },
  };
  w.requests.push(request);
  return request;
}

/** withdrawChangeRequest */
export function withdraw(sessionId: string | undefined, id: string): ChangeRequest {
  const w = worldOf(sessionId);
  const request = w.requests.find((r) => r.id === id);
  if (!request) throw new Problem(404, "not-found");
  personWith(w, request.memberId, "documents");
  if (request.status === "withdrawn") return request;
  if (request.status !== "submitted") throw new Problem(409, "change-request-already-resolved");
  return Object.assign(request, { status: "withdrawn", resolvedAt: new Date().toISOString() });
}

/** familyFileLink */
export function link(sessionId: string | undefined, fileId: string, origin: string) {
  const w = worldOf(sessionId);
  const request = w.requests.find((r) => r.submitted.files.some((f) => f.id === fileId));
  if (!request) throw new Problem(404, "not-found");
  personWith(w, request.memberId, "view", "documents");
  return { url: `${origin}/fake/v1/files/content`, expiresAt: new Date(Date.now() + 300_000).toISOString() };
}

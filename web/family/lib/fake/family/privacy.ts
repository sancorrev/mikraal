import type { AccountDeletionPreview, AffectedPerson, DataExport, LegalText, Privacy, PrivacyPerson, RetentionRule, RightsMember, RightsRequest } from "../../privacy/types";
import { deleteAccount, Problem } from "../server";
import { guardiansOf } from "./people";
import { forgetFamily, personWith, worldOf } from "./state";
import type { FakeChild, FakeExport, World } from "./worlds";

const HOUR = 3_600_000;
const AVAILABLE_HOURS = 72;
/** How long the invented server takes to prepare a copy. */
const TAKES = 1500;
const rule = (category: RetentionRule["category"], keepFor: number, unit: RetentionRule["unit"], onErasure: RetentionRule["onErasure"]): RetentionRule => ({ category, keepFor, unit, onErasure });
/** As mikraal.groups.privacy in the backend's application.yaml. */
const RETENTION = [
  rule("profile", 5, "rounds", "erase"), rule("documents", 5, "rounds", "erase"), rule("health", 5, "rounds", "erase"), rule("signatures", 5, "rounds", "keep"),
  rule("payments", 6, "years", "keep"), rule("activities", 5, "rounds", "erase"), rule("audit", 5, "rounds", "keep"),
];

const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isMine = (w: World, p: Pick<FakeChild, "id">) => w.holder?.id === p.id;
const memberOf = (w: World, p: FakeChild): RightsMember => ({ id: p.id, name: p.name, surnames: p.surnames, isMe: isMine(w, p) });
const inGroup = (w: World, p: Pick<FakeChild, "id">) => (w.lastDays[p.id] ?? w.today) >= w.today;
const canAsk = (w: World, p: FakeChild) => isMine(w, p) || p.myRights.includes("sign");
const openOf = (w: World, memberId: string) => w.rightsRequests.find((r) => r.member.id === memberId && (r.status === "submitted" || r.status === "accepted"));

function world(sessionId: string | undefined) {
  const w = worldOf(sessionId);
  if (!w.activeGroupId) throw new Problem(409, "no-active-group");
  return w;
}
const peopleIn = (w: World, groupId = w.activeGroupId): FakeChild[] => [...(w.holder && w.holder.groupId === groupId ? [w.holder] : []), ...w.children.filter((c) => c.groupId === groupId)];

/** viewPrivacy */
export function privacy(sessionId: string | undefined): Privacy {
  const w = world(sessionId);
  const signers = guardiansOf(sessionId).filter((g) => !g.isMe).map((g) => g.name);
  const people = peopleIn(w).map((p): PrivacyPerson => {
    const open = openOf(w, p.id);
    return { ...memberOf(w, p), inGroup: inGroup(w, p), canAsk: canAsk(w, p), whoCanAsk: canAsk(w, p) ? [] : signers, ...(w.lastDays[p.id] ? { lastDay: w.lastDays[p.id] } : {}), ...(open ? { openRequestId: open.id } : {}) };
  });
  return { answerWithinMonths: 1, copyAvailableHours: AVAILABLE_HOURS, draft: true, retention: RETENTION, people };
}

function seen({ readyFrom, ...copy }: FakeExport): DataExport {
  if (readyFrom === undefined || Date.now() < readyFrom) return clean(copy);
  const at = new Date(readyFrom).toISOString();
  return { ...clean(copy), status: "ready", readyAt: at, expiresAt: new Date(readyFrom + AVAILABLE_HOURS * HOUR).toISOString(), size: 17_300_000 };
}
const clean = <T extends object>(value: T) => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

/** listMyDataExports */
export const exports = (sessionId: string | undefined) => ({ exports: world(sessionId).exports.map(seen) });

/** requestDataExport */
export function askExport(sessionId: string | undefined, body: Record<string, unknown>): DataExport {
  const w = world(sessionId);
  const { id, memberId } = body;
  if (!isText(id) || (memberId !== undefined && !isText(memberId))) throw new Problem(400, "invalid-request");
  const member = memberId === undefined ? undefined : memberOf(w, personWith(w, memberId));
  const same = w.exports.find((e) => e.id === id) ?? w.exports.find((e) => e.member?.id === memberId && seen(e).status === "preparing");
  if (same) return seen(same);
  const made: FakeExport = { id, ...(member ? { member } : {}), status: "preparing", requestedAt: new Date().toISOString(), readyFrom: Date.now() + TAKES };
  w.exports.unshift(made);
  return seen(made);
}

/** downloadDataExport: a ZIP with nothing in it. */
export function download(sessionId: string | undefined, id: string) {
  const found = world(sessionId).exports.find((e) => e.id === id);
  if (!found) throw new Problem(404, "not-found");
  const { status } = seen(found);
  if (status !== "ready") throw new Problem(409, status === "preparing" ? "data-export-not-ready" : "data-export-expired");
  const empty = new Uint8Array(22);
  empty.set([0x50, 0x4b, 0x05, 0x06]);
  return new Response(empty, { headers: { "Content-Type": "application/zip", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

/** listMyRightsRequests */
export const requests = (sessionId: string | undefined) => ({ requests: world(sessionId).rightsRequests });

/** sendRightsRequest */
export function ask(sessionId: string | undefined, body: Record<string, unknown>): RightsRequest {
  const w = world(sessionId);
  const { id, memberId, kind } = body;
  if (!isText(id) || !isText(memberId) || (kind !== "withdrawal" && kind !== "erasure")) throw new Problem(400, "invalid-request");
  const person = personWith(w, memberId);
  if (!canAsk(w, person)) throw new Problem(403, "missing-right");
  const same = w.rightsRequests.find((r) => r.id === id);
  if (same) return same;
  if (openOf(w, memberId)) throw new Problem(409, "rights-request-open");
  if (kind === "withdrawal" && w.lastDays[memberId]) throw new Problem(409, "member-withdrawn");
  const by = new Date(`${w.today}T00:00:00Z`);
  by.setUTCMonth(by.getUTCMonth() + 1);
  const made: RightsRequest = {
    id, kind, status: "submitted", member: memberOf(w, person), submittedAt: `${w.today}T18:30:00Z`, submittedByMe: true, answerBy: by.toISOString().slice(0, 10), canCancel: true,
  };
  w.rightsRequests.unshift(made);
  return made;
}

/** cancelRightsRequest */
export function cancel(sessionId: string | undefined, id: string): RightsRequest {
  const w = world(sessionId);
  const found = w.rightsRequests.find((r) => r.id === id);
  if (!found) throw new Problem(404, "not-found");
  if (!canAsk(w, personWith(w, found.member.id))) throw new Problem(403, "missing-right");
  if (found.status !== "submitted" && found.status !== "cancelled") throw new Problem(409, "rights-request-closed");
  if (found.status === "submitted") Object.assign(found, { status: "cancelled", canCancel: false, resolvedAt: `${w.today}T19:00:00Z` });
  return found;
}

/** Not in the contract: what the group answers meanwhile. */
export function privacyMeanwhile(sessionId: string | undefined, does: object) {
  const w = world(sessionId);
  const { reject, accept } = does as { reject?: string; accept?: string };
  const r = w.rightsRequests.find((x) => x.status === "submitted");
  if (!r) throw new Problem(404, "not-found");
  Object.assign(r, { canCancel: false, resolvedAt: `${w.today}T19:00:00Z` }, reject ? { status: "rejected", reason: reject } : { status: "accepted", lastDay: accept });
  if (accept) w.lastDays[r.member.id] = accept;
}

/** viewAccountDeletion */
export function deletionPreview(sessionId: string | undefined): AccountDeletionPreview {
  const w = worldOf(sessionId);
  const affected = (p: FakeChild): AffectedPerson => ({ id: p.id, name: p.name, isMe: isMine(w, p), inGroup: inGroup(w, p), onlyGuardian: w.alone.includes(p.id) });
  return { groups: w.groups.map((g) => ({ groupId: g.id, groupName: g.name, onlyCoordinator: false, people: peopleIn(w, g.id).map(affected) })) };
}

/** deleteMyAccount */
export const deleteMyAccount = (sessionId: string | undefined) => forgetFamily(deleteAccount(sessionId));

/** viewLegalText: the samples of the backend. */
const DRAFT = "BORRADOR. Texto de muestra, no es un texto legal.";
const TEXTS: Record<string, Pick<LegalText, "title" | "paragraphs">> = {
  notice: { title: "Aviso legal", paragraphs: [DRAFT, "Aquí irán los datos de la entidad que ofrece mikraal, cómo contactar con ella y las condiciones de uso de la web y de la app."] },
  privacy: {
    title: "Política de privacidad",
    paragraphs: [
      DRAFT,
      "Aquí se explicará quién es responsable de los datos de cada familia, para qué se usan, cuánto tiempo se guardan y con quién se comparten.",
      "Puedes descargar una copia de tus datos, eliminar tu cuenta y pedir al grupo la baja o el borrado de los datos desde la app, en Familia.",
      "Las copias de seguridad caducan solas, con su propio plazo: lo que se borra desaparece de ellas cuando se renuevan.",
    ],
  },
  cookies: { title: "Cookies", paragraphs: [DRAFT, "mikraal usa solo las cookies necesarias para mantener tu sesión abierta. No usa cookies de publicidad ni de análisis."] },
};
export function legal(document: string): LegalText {
  const text = Object.hasOwn(TEXTS, document) ? TEXTS[document] : undefined;
  if (!text) throw new Problem(404, "not-found");
  return { document: document as LegalText["document"], version: "2026-12-draft", draft: true, language: "es-ES", ...text };
}

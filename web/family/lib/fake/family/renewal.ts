import { STEPS } from "../../renewal/steps";
import type {
  ConsentAnswer, FamilyRenewal, RenewalActor, RenewalAnswer, RenewalConsent, RenewalMember, RenewalSignature, RenewalStep, RenewalText, SavedStep,
} from "../../renewal/types";
import { Problem } from "../server";
import { openChangeOf } from "./data-changes";
import { pendingOf } from "./health";
import { digest, wordingFor } from "./signatures";
import { activeChildren, myName, worldOf } from "./state";
import type { FakeChild, FakeRenewal, FakeRenewing, World } from "./worlds";

/**
 * The fake renewal of package 10. What is done, what is missing and where to go on is worked out here, as in the backend.
 * The people come as in the proposals, oldest first; the real ones come in name order.
 */
const ANSWERS: Record<SavedStep, readonly RenewalAnswer[]> = {
  decision: ["continues", "not-continuing"],
  data: ["unchanged", "changed"],
  health: ["unchanged", "changed"],
  documents: ["reviewed", "later"],
};

const peopleOf = (w: World, r: FakeRenewal): FakeChild[] =>
  [...(w.holder && w.holder.groupId === w.activeGroupId ? [w.holder] : []), ...activeChildren(w).filter((c) => c.myRights.some((x) => x === "view" || x === "documents" || x === "sign"))]
    .filter((p) => r.members[p.id]);
const actorAt = (by: Omit<RenewalActor, "at">, at = new Date().toISOString()): RenewalActor => ({ ...by, at });

/** The texts of the new round: another version of those the group has, never signed yet. */
const textsOf = (w: World) =>
  w.types.filter((t) => t.documentClass === "read-and-sign" && w.texts[t.id]).map((t) => ({ type: t, current: { ...w.texts[t.id]!, versionId: w.renewal!.versions[t.id] ?? w.texts[t.id]!.versionId } }))
    .sort((a, b) => b.type.name.localeCompare(a.type.name));

function consentsOf(w: World, person: FakeChild, mine: FakeRenewing): RenewalConsent[] {
  return textsOf(w).map(({ type, current }) => {
    const given = mine.consents[type.id];
    return {
      documentTypeId: type.id, name: type.name, answerKind: type.answerKind ?? "acknowledge", mandatory: !w.renewal!.optional?.includes(type.id), versionId: current.versionId,
      wording: wordingFor(w, person.id, current).wording as RenewalConsent["wording"], ...(given ? { answer: given.answer, by: given.by } : {}),
    };
  });
}

function seen(w: World, person: FakeChild, siblings: readonly FakeChild[]): RenewalMember {
  const mine = w.renewal!.members[person.id]!;
  const isMe = person.id === w.holder?.id;
  const consents = consentsOf(w, person, mine);
  const has = (step: (typeof STEPS)[number]) => (step === "consents" ? !consents.some((c) => c.mandatory && !c.answer) : Boolean(mine.steps[step]));
  const leaving = mine.steps.decision?.answer === "not-continuing";
  const status = mine.completedBy ? "completed" : leaving ? "not_continuing" : mine.version === 0 ? "pending" : "in_progress";
  const over = status === "completed" || leaving;
  const canAct = isMe || person.myRights.includes("documents");
  const canSign = isMe || person.myRights.includes("sign");
  return {
    member: { id: person.id, name: person.name, surnames: person.surnames },
    isMe, from: person.section, to: mine.to ?? person.section, status, version: mine.version, steps: mine.steps, consents, canAct, canSign,
    currentStep: over ? "summary" : (STEPS.find((s) => !has(s)) ?? "summary"),
    missing: over ? [] : (["decision", "data", "health", "consents"] as const).filter((s) => !has(s)),
    canAnswerHealth: canAct && (isMe || person.myRights.includes("view")),
    healthOpened: w.healthOpened.has(person.id),
    whoCanSign: isMe ? ["Sofía Prieto Lara"] : ["Carla Molina Ruiz"],
    sharedWith: isMe ? [] : siblings.filter((s) => s !== person && s.id !== w.holder?.id).map((s) => s.id),
    withdrawn: mine.withdrawn ?? false,
    ...(mine.completedBy ? { completedAt: mine.completedBy.at, completedBy: mine.completedBy } : {}),
  };
}

/** getMyRenewal */
export function renewal(sessionId: string | undefined): { renewal?: FamilyRenewal } {
  const w = worldOf(sessionId);
  if (!w.activeGroupId || !w.renewal) return {};
  const people = peopleOf(w, w.renewal);
  if (people.length === 0) return {};
  const { roundId, roundName, validFrom, validTo, deadline, open } = w.renewal;
  const texts = new Map<string, RenewalText>();
  for (const p of people) {
    for (const { current } of textsOf(w)) {
      const shown = wordingFor(w, p.id, current);
      texts.set(`${current.versionId}/${shown.wording}`, { versionId: current.versionId, wording: shown.wording as RenewalText["wording"], language: "es-ES", text: shown.text, sha256: digest(shown.text) });
    }
  }
  return { renewal: { roundId, roundName, validFrom, validTo, deadline, open, members: people.map((p) => seen(w, p, people)), texts: [...texts.values()] } };
}

function changing(w: World, memberId: string) {
  const people = w.renewal ? peopleOf(w, w.renewal) : [];
  const person = people.find((p) => p.id === memberId);
  if (!person) throw new Problem(404, "not-found");
  const mine = w.renewal!.members[memberId]!;
  const now = seen(w, person, people);
  return { person, mine, now, after: () => seen(w, person, people) };
}

/** saveRenewalStep. `as`, only for the tests: somebody else answers. */
export function saveRenewalStep(sessionId: string | undefined, memberId: string, body: Record<string, unknown>, as?: Omit<RenewalActor, "at">): RenewalMember {
  const w = worldOf(sessionId);
  const { person, mine, now, after } = changing(w, memberId);
  const { version, step, answer, changeRequestId, signatures } = body as { version?: number; step?: string; answer?: RenewalAnswer; changeRequestId?: string; signatures?: RenewalSignature[] };
  const by = actorAt(as ?? { name: myName(sessionId).name, isMe: true, capacity: now.isMe ? "holder" : "guardian" });
  if (!as && !(step === "consents" ? now.canSign : step === "health" ? now.canAnswerHealth : now.canAct)) throw new Problem(403, "missing-right");
  if (now.withdrawn) throw new Problem(409, "member-withdrawn");
  if (mine.completedBy) throw new Problem(409, "renewal-already-completed");
  if (!w.renewal!.open) throw new Problem(409, "renewal-closed");
  if (step === "consents") {
    if (!signatures?.length) throw new Problem(400, "invalid-request");
    if (signatures.every((s) => mine.signatureIds.includes(s.id))) return now;
    if (version !== mine.version) throw new Problem(409, "renewal-changed");
    for (const s of signatures) {
      const text = textsOf(w).find((t) => t.current.versionId === s.versionId);
      if (!text) throw new Problem(409, "text-version-outdated");
      const shown = wordingFor(w, person.id, text.current);
      if (s.sha256 !== digest(shown.text) || s.wording !== shown.wording) throw new Problem(400, "text-mismatch");
      if ((text.type.answerKind === "yes-no") !== (s.answer !== undefined)) throw new Problem(400, "invalid-request");
      mine.consents[text.type.id] = { answer: (s.answer ?? "signed") as ConsentAnswer, by };
      mine.signatureIds.push(s.id);
    }
  } else {
    const which = step as SavedStep;
    if (!ANSWERS[which]?.includes(answer!)) throw new Problem(400, "invalid-request");
    const said: RenewalStep | undefined = mine.steps[which];
    // The same person sending the same again: it changes nothing.
    if (said?.answer === answer && said?.changeRequestId === changeRequestId && said?.by.isMe === by.isMe) return now;
    if (version !== mine.version) throw new Problem(409, "renewal-changed");
    if (answer === "changed") {
      const request = which === "data" ? openChangeOf(w, person) : pendingOf(w, person);
      if (!changeRequestId || request?.id !== changeRequestId) throw new Problem(400, "invalid-request");
    }
    if (which === "health" && answer === "unchanged" && !as && !now.healthOpened) throw new Problem(409, "health-record-not-opened");
    mine.steps[which] = { answer: answer!, by, ...(changeRequestId ? { changeRequestId } : {}) };
  }
  mine.version++;
  return after();
}

/** completeRenewal */
export function completeRenewal(sessionId: string | undefined, memberId: string): RenewalMember {
  const w = worldOf(sessionId);
  const { mine, now, after } = changing(w, memberId);
  if (!now.canAct) throw new Problem(403, "missing-right");
  if (mine.completedBy) return now;
  if (now.withdrawn) throw new Problem(409, "member-withdrawn");
  if (!w.renewal!.open) throw new Problem(409, "renewal-closed");
  if (now.missing.length > 0 || now.status === "not_continuing") throw new Problem(409, "renewal-incomplete");
  mine.completedBy = actorAt({ name: myName(sessionId).name, isMe: true, capacity: now.isMe ? "holder" : "guardian" });
  mine.version++;
  return after();
}

/** Not in the contract: what somebody else, or the group, does meanwhile. */
export function meanwhile(sessionId: string | undefined, event: { memberId?: string; step?: string; answer?: string; close?: boolean; newVersionOf?: string }) {
  const w = worldOf(sessionId);
  const r = w.renewal;
  if (!r) throw new Problem(404, "not-found");
  if (event.close) r.open = false;
  if (event.newVersionOf) {
    const t = w.texts[event.newVersionOf]!;
    r.versions[event.newVersionOf] = t.versionId.replace("-a000-", "-a001-");
    t.text = `Texto nuevo de la versión de prueba.\n\n${t.text}`;
  }
  if (event.memberId) saveRenewalStep(sessionId, event.memberId, { step: event.step, answer: event.answer, version: r.members[event.memberId]!.version }, { name: "Sergio", isMe: false, capacity: "guardian" });
}

import type { RenewalConsent, RenewalMember, RenewalStepName } from "./types";

/**
 * Where a family is in its renewal. Each step is answered for all the children at once, and what is done, by whom and
 * where to go on is the server's (`currentStep`); here it is only put together for several.
 */
export const STEPS = ["decision", "data", "health", "documents", "consents"] as const satisfies readonly RenewalStepName[];

/** What the account can do with each one's renewal, besides what the server says. */
export interface Able {
  /** Somebody whose data the account cannot see is not asked about them. */
  seesData: (m: RenewalMember) => boolean;
  /** Something of theirs has to be delivered: without it the step of documents is not shown. */
  needsDocuments: (m: RenewalMember) => boolean;
}

export const isFinished = (m: RenewalMember) => m.status === "completed" || m.status === "not_continuing";
/** Those the account answers for and can still change. */
export const answerable = (members: readonly RenewalMember[]) => members.filter((m) => m.canAct && m.status !== "completed" && !m.withdrawn);
/** Those who go on to the steps after the first one. */
export const continuing = (members: readonly RenewalMember[]) => answerable(members).filter((m) => m.steps.decision?.answer === "continues");
/** Nobody has said anything yet. */
export const isUntouched = (members: readonly RenewalMember[]) => members.every((m) => m.status === "pending" && Object.keys(m.steps).length === 0);

const unsigned = (m: RenewalMember) => m.consents.filter((c) => c.answer === undefined);
export const isDone = (m: RenewalMember, step: RenewalStepName) => (step === "consents" ? !unsigned(m).some((c) => c.mandatory) : m.steps[step] !== undefined);

/** The step is left for this member, from the one the server says on. */
export function isLeft(m: RenewalMember, step: RenewalStepName, able: Able): boolean {
  if (m.currentStep === "summary") return false;
  if (STEPS.indexOf(step) < STEPS.indexOf(m.currentStep) || isDone(m, step)) return false;
  return step !== "documents" || able.needsDocuments(m);
}

/** The server decides it again when it is sent: this is only not to ask for what cannot be answered. */
export function canDo(m: RenewalMember, step: RenewalStepName, able: Able): boolean {
  if (step === "consents") return m.canSign;
  if (step === "health") return m.canAnswerHealth;
  return m.canAct && (step !== "data" || able.seesData(m));
}

export type Place =
  | { at: RenewalStepName | "summary" }
  /** The account has done its part, and somebody else has to do the rest. */
  | { at: "waiting"; left: { step: RenewalStepName; members: RenewalMember[] }[] }
  /** Finished, or not continuing. */
  | { at: "finished" };

/** The first step with something the account can do; after all of them, the summary. */
export function whereNow(members: readonly RenewalMember[], able: Able): Place {
  const mine = answerable(members);
  if (mine.some((m) => !m.steps.decision)) return { at: "decision" };
  const going = continuing(members);
  if (going.length === 0) return { at: "finished" };
  const others: { step: RenewalStepName; members: RenewalMember[] }[] = [];
  for (const step of STEPS) {
    const left = going.filter((m) => isLeft(m, step, able));
    if (left.some((m) => canDo(m, step, able))) return { at: step };
    if (left.length > 0) others.push({ step, members: left });
  }
  return ready(members).length > 0 ? { at: "summary" } : { at: "waiting", left: others };
}

/** Only finishing is left for them. */
export const ready = (members: readonly RenewalMember[]) => continuing(members).filter((m) => m.missing.length === 0);

/** The steps of this family, in order: the one of documents only if somebody needs it or it is already answered. */
export const stepsShown = (members: readonly RenewalMember[], able: Able, withDocuments = false) =>
  STEPS.filter((s) => s !== "documents" || withDocuments || answerable(members).some((m) => m.steps.decision?.answer !== "not-continuing" && (able.needsDocuments(m) || m.steps.documents)));

/** The same text for several members, to read it once. */
export interface ToSign {
  consent: RenewalConsent;
  members: RenewalMember[];
}
export function textsOf(members: readonly RenewalMember[]): ToSign[] {
  const found = new Map<string, ToSign>();
  for (const m of members) {
    for (const consent of m.consents) {
      const key = `${consent.versionId}/${consent.wording}`;
      const same = found.get(key);
      if (same) same.members.push(m);
      else found.set(key, { consent, members: [m] });
    }
  }
  return [...found.values()];
}
export const consentOf = (m: RenewalMember, { consent }: ToSign) => m.consents.find((c) => c.versionId === consent.versionId);

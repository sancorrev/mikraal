import { ApiError } from "../http";
import type { FamilyRenewal, RenewalActor, RenewalMember, StepAnswer } from "./types";

export interface ToSave {
  /** As they were on screen. */
  member: RenewalMember;
  answer: StepAnswer;
}

/** Somebody else answered the same step meanwhile, and something different. */
export interface Overtaken extends ToSave {
  /** As they are now. */
  now: RenewalMember;
  by: RenewalActor;
}

/** Why something was not saved. `busy`: somebody else keeps answering at the same time. `moved`: the renewal is not as it was on screen, and has to be looked at again. */
export type Problem = "offline" | "server" | "moved" | "text-changed" | "not-opened" | "wrong" | "busy";

export interface Saved {
  /** The newest of each one, saved or not. */
  members: RenewalMember[];
  saved: string[];
  overtaken: Overtaken[];
  problem?: Problem;
}

export interface RenewalWriter {
  save(memberId: string, version: number, answer: StepAnswer): Promise<RenewalMember>;
  /** As it is now, to see what somebody else has said. */
  mine(): Promise<FamilyRenewal | undefined>;
}

const PROBLEMS: Record<string, Problem> = {
  offline: "offline",
  "renewal-changed": "busy",
  "renewal-closed": "moved",
  "renewal-already-completed": "moved",
  "renewal-incomplete": "moved",
  "member-withdrawn": "moved",
  "not-found": "moved",
  "missing-right": "moved",
  "text-version-outdated": "text-changed",
  "text-mismatch": "text-changed",
  "health-record-not-opened": "not-opened",
};
function problemOf(e: unknown): Problem {
  if (!(e instanceof ApiError)) return "server";
  return PROBLEMS[e.code] ?? (e.status === 403 || e.status === 404 ? "moved" : e.status === 400 ? "wrong" : "server");
}

/** What somebody has said in that step: their answer, who and when. */
function saidIn(m: RenewalMember, answer: StepAnswer) {
  if (answer.step !== "consents") {
    const step = m.steps[answer.step];
    return step && { answers: [step.answer], by: step.by };
  }
  const signed = m.consents.filter((c) => c.answer && c.by && answer.signatures.some((s) => s.versionId === c.versionId));
  return signed[0] && { answers: signed.map((c) => c.answer!), by: signed[0].by! };
}
const wantedOf = (a: StepAnswer): string[] => (a.step === "consents" ? a.signatures.map((s) => s.answer ?? "signed") : [a.answer]);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Of health it is only told that it was looked at, so two people never disagree on it. */
const agrees = (answer: StepAnswer, theirs: readonly string[]) => (answer.step === "health" ? true : same(theirs, wantedOf(answer)));

/** The times it tries again when somebody else is answering other steps at the same time. */
const TRIES = 3;

/**
 * Saves a step for one or several members, a request each. If the renewal changed meanwhile (409 `renewal-changed`), it
 * looks at what changed: another step does not get in the way and the answer is sent again; the same step with the same
 * answer is already done; with a different one, nobody is overwritten and it is told. It stops at the first that does
 * not go through for another reason, and what was saved stays saved.
 */
export async function saveStep(wanted: readonly ToSave[], api: RenewalWriter): Promise<Saved> {
  const result: Saved = { members: [], saved: [], overtaken: [] };
  for (const w of wanted) {
    let { member } = w;
    try {
      for (let left = TRIES; ; left--) {
        try {
          result.members.push(await api.save(member.member.id, member.version, w.answer));
          result.saved.push(member.member.id);
          break;
        } catch (e) {
          if (!(e instanceof ApiError && e.code === "renewal-changed") || left === 1) throw e;
          const now = (await api.mine())?.members.find((m) => m.member.id === member.member.id);
          if (!now) throw new ApiError("not-found", 404);
          const theirs = saidIn(now, w.answer);
          if (theirs && !same(theirs, saidIn(w.member, w.answer))) {
            result.members.push(now);
            if (agrees(w.answer, theirs.answers)) result.saved.push(now.member.id);
            else result.overtaken.push({ ...w, now, by: theirs.by });
            break;
          }
          member = now;
        }
      }
    } catch (e) {
      return { ...result, problem: problemOf(e) };
    }
  }
  return result;
}

/** Finishes them one by one. Finishing somebody again changes nothing. */
export async function completeAll(members: readonly RenewalMember[], complete: (memberId: string) => Promise<RenewalMember>): Promise<Saved> {
  const result: Saved = { members: [], saved: [], overtaken: [] };
  for (const { member } of members) {
    try {
      result.members.push(await complete(member.id));
      result.saved.push(member.id);
    } catch (e) {
      return { ...result, problem: problemOf(e) };
    }
  }
  return result;
}

/** What came back takes the place of what there was. */
export const withNewer = (renewal: FamilyRenewal, newer: readonly RenewalMember[]): FamilyRenewal => ({
  ...renewal,
  members: renewal.members.map((m) => newer.reduce((now, n) => (n.member.id === m.member.id ? n : now), m)),
});

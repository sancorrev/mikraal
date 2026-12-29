import type { HealthAccess, HealthChange, HealthContent, HealthRecord, NewHealthChange } from "../../health/types";
import { Problem } from "../server";
import { declarationOf, SWIMS, type FakeHealth } from "./health-samples";
import { guardiansOf } from "./people";
import { childWith, holderOf, worldOf } from "./state";
import type { FakeChild, World } from "./worlds";

/** The fake health record of package 07. */
const ANSWERS = ["yes", "no", "unanswered"];

const healthOf = (w: World, person: FakeChild): FakeHealth => (w.health[person.id] ??= { changes: [], accesses: [] });
export const pendingOf = (w: World, person: FakeChild) => healthOf(w, person).changes.find((c) => c.status === "submitted");

/** The person, if the account can see their health. */
function seen(sessionId: string | undefined, memberId?: string) {
  const w = worldOf(sessionId);
  return { w, person: memberId === undefined ? holderOf(w) : childWith(w, memberId, "view"), isMe: memberId === undefined };
}

/** getChildHealth and getMyHealth. As the real one, it leaves a trace: a period asks for the record to have been opened. */
export function health(sessionId: string | undefined, memberId?: string): HealthRecord {
  const { w, person, isMe } = seen(sessionId, memberId);
  const { approved, changes, unreadable } = healthOf(w, person);
  w.healthOpened.add(person.id);
  const pendingChange = pendingOf(w, person);
  const lastResolution = changes.filter((c) => c.status !== "submitted" && c.status !== "withdrawn").at(-1);
  return {
    memberId: person.id,
    ...(approved ? { approved } : {}),
    ...(pendingChange ? { pendingChange } : {}),
    ...(lastResolution ? { lastResolution } : {}),
    form: { fields: isMe ? [] : [SWIMS] },
    suggestedContacts: (isMe ? holderOf(w).authorizations : guardiansOf(sessionId)).map(({ name, surnames, relationship }) => ({ name, surnames, ...(relationship ? { relationship } : {}) })),
    declaration: declarationOf(isMe ? "adult" : "guardian"),
    canSubmit: isMe || person.myRights.includes("documents"),
    ...(unreadable ? { unreadable } : {}),
  };
}

/** listChildHealthAccesses and listMyHealthAccesses */
export function healthAccesses(sessionId: string | undefined, memberId?: string): { accesses: HealthAccess[] } {
  const { w, person } = seen(sessionId, memberId);
  return { accesses: healthOf(w, person).accesses };
}

/** submitChildHealthChange and submitMyHealthChange: another one takes the place of the one under review. */
export function sendHealth(sessionId: string | undefined, body: Record<string, unknown>, memberId?: string): HealthChange {
  const { w, person, isMe } = seen(sessionId, memberId);
  if (!isMe && !person.myRights.includes("documents")) throw new Problem(403, "missing-right");
  const { id, content, declaration } = body as unknown as NewHealthChange;
  if (!id || !content || !isValid(content)) throw new Problem(400, "invalid-request");
  const mine = healthOf(w, person);
  const again = mine.changes.find((c) => c.id === id);
  if (again) return again;
  const signed = declarationOf(isMe ? "adult" : "guardian");
  if (declaration?.version !== signed.version) throw new Problem(409, "text-version-outdated");
  if (declaration.sha256 !== signed.sha256) throw new Problem(400, "text-mismatch");
  for (const c of mine.changes) if (c.status === "submitted") c.status = "withdrawn";
  const change: HealthChange = { id, status: "submitted", submittedAt: new Date().toISOString(), submitted: content };
  mine.changes.push(change);
  mine.unreadable = undefined;
  return change;
}

/** What the backend refuses: something written without a «yes», a «yes» without saying what, or something empty. */
function isValid(c: HealthContent): boolean {
  const written = (text: unknown) => text === undefined || (typeof text === "string" && text.trim() !== "");
  const lists = [c.allergies, c.medication].every((l) => ANSWERS.includes(l?.answer) && (l.answer === "yes") === l.items.length > 0);
  const blocks = [c.diet, c.conditions, c.observations].every((b) => ANSWERS.includes(b?.answer) && (b.answer === "yes") === (b.details !== undefined) && written(b.details));
  const items = lists && c.allergies.items.every((i) => i.what?.trim() && written(i.reaction) && written(i.action)) && c.medication.items.every((i) => i.name?.trim() && written(i.dose) && written(i.schedule) && typeof i.carriesIt === "boolean");
  return items && blocks && c.emergencyContacts.length <= 5 && c.emergencyContacts.every((p) => p.name?.trim() && p.phone?.trim().length >= 3 && written(p.relationship));
}

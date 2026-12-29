import type { SeenGuardian } from "../children/types";
import { childrenApi } from "../children/client";
import { documentsApi } from "../documents/client";
import type { FamilyDocument } from "../documents/types";
import { ApiError } from "../http";
import { ownRecordApi } from "../me/client";
import { ME } from "../me/types";
import type { ReviewedData } from "../update-periods/describe";
import { delivered } from "../update-periods/describe";
import { renewalApi } from "./client";
import { saveStep, withNewer, type RenewalWriter } from "./save";
import type { Able } from "./steps";
import type { FamilyRenewal, RenewalMember } from "./types";

type Carer = Pick<SeenGuardian, "personId" | "name" | "surnames">;

/** What the steps say of each one, which does not come with the renewal. Nothing of health: that has its own screen. */
export interface RenewalRecord {
  data?: ReviewedData;
  carers: readonly Carer[];
  documents: readonly FamilyDocument[];
}

export interface OpenRenewal {
  renewal?: FamilyRenewal;
  records: Record<string, RenewalRecord>;
}

/** A change sent from its own screen, that the renewal has to know about. */
export interface ChangeToSave {
  memberId: string;
  step: "data" | "health";
  requestId: string;
}

export const placeOf = (m: Pick<RenewalMember, "isMe" | "member">) => (m.isMe ? ME : m.member.id);

/** The account may do somebody's renewal and not see their data: then it is not asked about them. */
const ifAllowed = <T>(asked: Promise<T>) =>
  asked.catch((e: unknown) => {
    if (e instanceof ApiError && e.status === 403) return undefined;
    throw e;
  });

async function recordOf(m: RenewalMember): Promise<RenewalRecord> {
  const [overview, data] = await Promise.all([
    ifAllowed(documentsApi.of(placeOf(m))),
    m.isMe ? ownRecordApi.view().then((r) => r && { ...r, carers: r.authorizations }) : ifAllowed(childrenApi.record(m.member.id).then((r) => ({ ...r, carers: r.guardians }))),
  ]);
  return { data, carers: data?.carers ?? [], documents: delivered(overview?.documents ?? []) };
}

export const writer = (language: string): RenewalWriter => ({ save: renewalApi.save, mine: () => renewalApi.mine(language) });

/**
 * The renewal as it is now. Before showing it, it saves the changes that were sent from another screen: their request is
 * already with the group, and here only its id is written down.
 */
export async function openRenewal(language: string, sent: readonly ChangeToSave[]): Promise<OpenRenewal> {
  let renewal = await renewalApi.mine(language);
  if (!renewal) return { records: {} };
  for (const c of sent) {
    const member = renewal.members.find((m) => m.member.id === c.memberId);
    if (!renewal.open || !member?.canAct || member.status === "completed" || member.withdrawn) continue;
    const { members, problem } = await saveStep([{ member, answer: { step: c.step, answer: "changed", changeRequestId: c.requestId } }], writer(language));
    if (problem === "offline" || problem === "server") throw new ApiError(problem, problem === "offline" ? 0 : 500);
    renewal = withNewer(renewal, members);
  }
  const mine = renewal.members.filter((m) => m.canAct);
  const records = await Promise.all(mine.map(recordOf));
  return { renewal, records: Object.fromEntries(mine.map((m, i) => [m.member.id, records[i]!])) };
}

/** Something that has to be delivered and nobody has sent yet. Whether it expires soon is for the server to say. */
export const isToDeliver = (d: FamilyDocument) =>
  !d.openRequest && (Boolean(d.lastRejected) || d.status === "expired" || d.status === "expiring-soon" || (d.status === "missing" && (d.type.mandatory || d.requested)));

export const toDeliver = (record: RenewalRecord | undefined) => (record?.documents ?? []).filter(isToDeliver);

export const ableWith = (records: OpenRenewal["records"]): Able => ({
  seesData: (m) => records[m.member.id]?.data !== undefined,
  needsDocuments: (m) => toDeliver(records[m.member.id]).length > 0,
});

import type { MessageKey } from "@mikraal/common/i18n";
import { answerPlace } from "../activities/places";
import { STEPS } from "../enrollment/steps";
import { ME } from "../me/types";
import { announcementPlace } from "../notices/places";
import { paymentPlace } from "../payments/places";
import { RENEWAL } from "../renewal/places";
import type { HomeInReview, HomePendingItem, HomeTarget } from "./types";

/**
 * How each row of the home is told and where it leads. What is pending, for whom and in what order is the server's;
 * here there are only words and addresses. A kind this version does not know gets a generic row (package 09).
 */
export interface RowText {
  /** Used when the server gives no reference with a name. */
  title: MessageKey;
  /** What has to be done, under the title, if the title does not say it all. */
  detail?: MessageKey;
  /** The button, when it is the first one. */
  button: MessageKey;
}

const PENDING: Record<string, RowText> = {
  "document-missing": { title: "home.kind.document", detail: "home.missing", button: "documents.deliver" },
  "document-expired": { title: "home.kind.document", detail: "home.expired", button: "documents.sendNew" },
  "document-rejected": { title: "home.kind.document", detail: "home.rejected", button: "documents.sendAgain" },
  "signature-pending": { title: "home.kind.document", detail: "home.signature", button: "home.readAndSign" },
  "update-confirmation": { title: "home.kind.update", detail: "home.update", button: "home.open" },
  renewal: { title: "home.kind.renewal", button: "home.renew" },
  "reading-confirmation": { title: "home.kind.announcement", detail: "home.reading", button: "home.open" },
  "activity-place-offered": { title: "home.kind.activity", detail: "activity.offered", button: "home.seePlace" },
  "activity-to-sign": { title: "home.kind.activity", detail: "activity.toSign", button: "home.readAndSign" },
  "activity-to-sign-again": { title: "home.kind.activity", detail: "activity.toSignAgain", button: "home.readAndSign" },
  "payment-to-send": { title: "home.kind.payment", detail: "home.toPay", button: "home.pay" },
  "payment-rejected": { title: "home.kind.payment", detail: "home.anotherProof", button: "home.open" },
  "enrollment-draft": { title: "home.kind.enrollment", detail: "home.halfDone", button: "application.resume" },
};
const UNKNOWN: RowText = { title: "home.kind.unknown", detail: "home.unknown", button: "home.open" };

export const pendingText = (item: Pick<HomePendingItem, "kind">) => PENDING[item.kind] ?? UNKNOWN;

const IN_REVIEW: Record<string, MessageKey> = {
  "document-in-review": "home.kind.document",
  "enrollment-in-review": "home.kind.enrollment",
  "payment-in-review": "home.kind.payment",
};
export const inReviewTitle = (item: Pick<HomeInReview, "kind">): MessageKey => IN_REVIEW[item.kind] ?? "home.kind.unknown";

/** A change to somebody's record, of health or of data. */
export const isRecordChange = (item: Pick<HomeInReview, "kind">) => item.kind === "health-in-review" || item.kind === "data-change-in-review";

/** The areas that can fail, in the person's words. */
const AREAS: Record<string, MessageKey> = {
  documents: "home.area.documents",
  enrollments: "home.area.enrollments",
  health: "home.area.health",
  "data-changes": "home.area.dataChanges",
  "update-periods": "home.area.updatePeriods",
  renewal: "home.area.renewal",
  board: "home.area.board",
  invitations: "home.area.invitations",
  activities: "home.area.activities",
  payments: "home.area.payments",
};
export const areaName = (key: string): MessageKey => AREAS[key] ?? "home.area.other";

const documentsOf = (place: string) => `/familia/${place}/documentos`;

/** Where a row leads, with the person already chosen. Only opaque ids in the address. */
function placeOf(target: HomeTarget, document: (memberId: string, typeId: string) => string, enrollment: (id: string) => string): string {
  const [first, ...others] = target.memberIds;
  const { referenceId, screen } = target;
  if (screen === "enrollment" && referenceId) return enrollment(referenceId);
  if (screen === "signature" && referenceId && first) return `/firmar/${referenceId}/${target.memberIds.join("/")}`;
  if (screen === "document" && referenceId && first) {
    // The same document of several children: each one has its own, so the person says whose first.
    return others.length > 0 ? `/entregar/${referenceId}/${target.memberIds.join("/")}` : document(target.forMe ? ME : first, referenceId);
  }
  if (screen === "data-change" && first && referenceId) return `/familia/${target.forMe ? ME : first}/datos/${referenceId}`;
  if (screen === "update-period" && referenceId) return `/revisar/${referenceId}`;
  if (screen === "renewal") return RENEWAL;
  if (screen === "health" && first) return `/familia/${target.forMe ? ME : first}/salud`;
  if (screen === "activity" && referenceId) return answerPlace(referenceId);
  if (screen === "payment" && referenceId) return paymentPlace(referenceId);
  if (screen === "announcement" && referenceId) return announcementPlace(referenceId);
  return "/inicio";
}

export const pendingPlace = (item: Pick<HomePendingItem, "kind" | "target">) =>
  placeOf(
    item.target,
    // A rejected one goes first to where the group's reason is.
    (member, type) => (item.kind === "document-rejected" ? documentsOf(member) : `${documentsOf(member)}/${type}/entregar`),
    (id) => `/solicitud/seguir/${id}`,
  );

export const inReviewPlace = (item: Pick<HomeInReview, "target">) =>
  placeOf(
    item.target,
    (member, type) => `${documentsOf(member)}/${type}`,
    (id) => `${STEPS.sent}/${id}`,
  );

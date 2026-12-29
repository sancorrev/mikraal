import type { Enrollment, InboxEnrollment, Occupancy } from "@/lib/enrollments/types";
import { catalogue, type MessageKey, type Translate } from "@/lib/i18n";
import type { Status } from "../StatusChip";

const NOTICES: Readonly<Record<InboxEnrollment["notices"][number], { kind: Status["kind"]; label: MessageKey }>> = {
  "possible-duplicate": { kind: "action", label: "enrollments.notice.possible-duplicate" },
  "sibling-in-group": { kind: "note", label: "enrollments.notice.sibling-in-group" },
  adult: { kind: "note", label: "enrollments.notice.adult" },
};

/** What is worth knowing before opening it. One that is new in the server is left out: it has no words here. */
export const noticeMarks = (t: Translate, notices: InboxEnrollment["notices"]): Status[] =>
  notices.flatMap((notice) => {
    const mark = NOTICES[notice];
    return mark ? [{ kind: mark.kind, label: t(mark.label) }] : [];
  });

/** «24 de 24 plazas». Without a cap, only how many there are. */
export const placesText = (t: Translate, { taken, capacity }: Occupancy) =>
  capacity === undefined ? t("enrollments.taken", { taken }) : t("enrollments.places", { taken, capacity });

/** The relationship comes as a code; one without words here is not shown as a code. */
export function relationshipText(t: Translate, relationship: string | undefined): string | undefined {
  const key = `relationship.${relationship}`;
  return catalogue.has(key) ? t(key) : undefined;
}

/** How it is now. The contract does not say who decided it. */
export function stateText(t: Translate, { status, decidedAt, waitlistedSince }: Enrollment, when: (moment: string) => string): string {
  const at = status === "waitlisted" ? waitlistedSince : decidedAt;
  const key = `enrollments.state.${status}`;
  const text = t(catalogue.has(key) ? key : "enrollments.state.other");
  return at ? `${text} ${t("enrollments.state.since", { date: when(at) })}` : text;
}

import type { Translate } from "@/lib/i18n";
import { appAccess } from "@/lib/roster/app-access";
import type { RosterMember } from "@/lib/roster/types";
import type { RowInBrief } from "../DataTable";
import type { Status } from "../StatusChip";
import { Avatar } from "../ui/avatar";

const fullName = ({ name, surnames }: { name: string; surnames: string }) => `${name} ${surnames}`;

/** Somebody of the roster on a phone. Nothing about health, not even whether there is any. */
export function memberInBrief(t: Translate, member: RosterMember, wasAsked: boolean): RowInBrief {
  const { adult, section, guardians, pendingDocuments: pending, refusedConsents = [] } = member;
  const names = guardians.map(fullName).join(", ");
  const asks: Status[] = [
    ...(pending ? [{ kind: "action", label: t(pending === 1 ? "roster.brief.documents.one" : "roster.brief.documents.many", { count: pending }) } as const] : []),
    ...(wasAsked ? [{ kind: "neutral", label: t("roster.brief.asked") } as const] : []),
    ...(appAccess(member) === "none" ? [{ kind: "action", label: t("roster.brief.noApp") } as const] : []),
  ];
  return {
    lead: <Avatar name={fullName(member)} />,
    aside: section?.name ?? t("roster.noSection"),
    details: [
      ...(adult ? [{ text: t("roster.adult") }] : []),
      ...(names ? [{ label: t("roster.guardians"), text: names }] : adult ? [] : [{ text: t("roster.brief.noGuardians") }]),
    ],
    statuses: [
      // Without a number the server has not said how their documents are, and neither does this.
      ...(asks.length === 0 && pending === 0 ? [{ kind: "done", label: t("roster.documents.done") } as const] : asks),
      ...refusedConsents.map(({ name }) => ({ kind: "note", label: t("roster.refused", { name }) }) as const),
    ],
  };
}

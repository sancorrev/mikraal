"use client";

import { useLocale, useT } from "@/components/Locale";
import { shortName } from "@/lib/groups/names";
import type { PendingInvitation } from "@/lib/invitations/types";
import { joinNames } from "@/lib/people";
import { Row, RowIcon } from "./pieces";

/** «Para unirte como familia de Nora y Mario.» */
export function useInvitedFor(invitation: PendingInvitation) {
  const t = useT();
  const locale = useLocale();
  return invitation.type === "holder"
    ? t("home.invitedHolder")
    : t("home.invitedGuardian", { names: joinNames(locale, invitation.people.map((p) => p.name)) });
}

export function InvitationRow({ invitation }: { invitation: PendingInvitation }) {
  return (
    <li>
      <Row href={`/invitaciones/${invitation.id}`} lead={<RowIcon name="people" />} title={shortName(invitation.groupName)} detail={useInvitedFor(invitation)} />
    </li>
  );
}

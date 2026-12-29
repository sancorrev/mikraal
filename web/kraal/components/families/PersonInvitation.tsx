"use client";

import { useState } from "react";
import { moment } from "@/lib/dates";
import { lastInvitation, openInvitation } from "@/lib/families/inviting";
import type { AppPerson } from "@/lib/families/people";
import type { Invitation } from "@/lib/families/types";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { CancelForm } from "./CancelForm";
import { InviteForm } from "./InviteForm";

interface PersonInvitationProps {
  person: Pick<AppPerson, "id" | "name" | "surnames" | "appState">;
  /** Whose record they see, besides their own. */
  sees: readonly string[];
  /** The ones the record has. */
  invitations: readonly Invitation[];
  onDone: (text: string) => void;
  onOvertaken: () => void;
}

/** How the last invitation of somebody is and, if they have no account, what can be done. For whoever manages families. */
export function PersonInvitation({ person, sees, invitations, onDone, onOvertaken }: PersonInvitationProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [asking, setAsking] = useState<"invite" | "cancel">();
  const last = lastInvitation(invitations, person.id);
  const open = openInvitation(invitations, person.id);
  const name = `${person.name} ${person.surnames}`;
  const at = (value: string) => moment(value, timeZone, locale);
  const settle = (next: () => void) => {
    setAsking(undefined);
    next();
  };
  if (person.appState === "active") return null;

  return (
    <>
      {last && (
        <Facts
          facts={[{ label: t("invitation.label"), value: t(`invitation.${last.status}`, { email: last.email, date: at(last.createdAt), until: at(last.expiresIn) }) }]}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="plain" aria-label={t(open ? "invitation.againFor" : "invitation.for", { name })} onClick={() => setAsking("invite")}>
          {t(open ? "invite.again" : "invite.open")}
        </Button>
        {open && (
          <Button variant="plain" aria-label={t("uninvite.openOf", { name })} onClick={() => setAsking("cancel")}>
            {t("uninvite.open")}
          </Button>
        )}
      </div>
      <ReviewDialog isOpen={asking !== undefined} onOpenChange={() => setAsking(undefined)}>
        {asking === "cancel" ? (
          <CancelForm
            open={open ? [{ id: open.id, name, email: open.email }] : []}
            onDone={(text) => settle(() => onDone(text))}
            onOvertaken={() => settle(onOvertaken)}
          />
        ) : (
          <InviteForm
            people={[{ ...person, sees, email: last?.email, isInvited: open !== undefined }]}
            onDone={(text) => settle(() => onDone(text))}
            onOvertaken={() => settle(onOvertaken)}
          />
        )}
      </ReviewDialog>
    </>
  );
}

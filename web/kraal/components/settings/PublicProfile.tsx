"use client";

import { Smartphone } from "lucide-react";
import { useId } from "react";
import type { PublicProfile as Profile, Visibility } from "@/lib/settings/types";
import { StatusChip } from "../StatusChip";
import { useTexts } from "../Texts";

interface PublicProfileProps {
  profile: Profile;
  visibility: Visibility;
  isVerified: boolean;
}

/** What anybody who finds the group reads of it, and nothing else. */
export function PublicProfile({ profile, visibility, isVerified }: PublicProfileProps) {
  const t = useTexts();
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-card bg-brand-soft p-5 [--ink-soft:var(--ink)]">
      <h2 id={id} className="flex items-center gap-3 text-strong">
        <Smartphone aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
        {t("profile.title")}
      </h2>
      <p className="text-small">{t(isVerified ? `profile.who.${visibility}` : "profile.who.nobody")}</p>
      <div className="flex flex-col items-start gap-4 rounded-card bg-surface p-5 wrap-anywhere">
        <div>
          <p className="text-heading">{profile.name}</p>
          <p>{profile.town}</p>
        </div>
        <StatusChip
          kind={profile.enrollmentOpen ? "done" : "note"}
          label={
            profile.enrollmentOpen
              ? profile.roundName ? t("profile.openRound", { round: profile.roundName }) : t("settings.enrollment.open")
              : t("settings.enrollment.closed")
          }
        />
        <ul className="flex flex-col gap-1">
          {profile.sections.map(({ name, type, minAge, maxAge }) => (
            <li key={`${type} ${name}`}>{t("profile.section", { name, from: minAge, to: maxAge })}</li>
          ))}
        </ul>
      </div>
      <p className="text-small">{t("profile.hidden")}</p>
    </section>
  );
}

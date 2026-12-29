"use client";

import { Smartphone } from "lucide-react";
import type { PublicProfile as Profile, Visibility } from "@/lib/settings/types";
import { BrandPanel } from "../BrandPanel";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { StatusChip } from "../StatusChip";
import { useTexts } from "../Texts";
import { Card } from "../ui/card";

interface PublicProfileProps {
  profile: Profile;
  visibility: Visibility;
  isVerified: boolean;
}

/** What anybody who finds the group reads of it, and nothing else. */
export function PublicProfile({ profile, visibility, isVerified }: PublicProfileProps) {
  const t = useTexts();
  return (
    <Card>
      <FamilyView icon={Smartphone} title={t("profile.title")}>
        <p className="text-small text-ink-soft">{t(isVerified ? `profile.who.${visibility}` : "profile.who.nobody")}</p>
        <FamilyFrame
          // As it opens in the app: the name on the purple, with the feather.
          top={
            <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[38%]" />} className="rounded-none">
              <div className="pr-[40%]">
                <p className="text-heading">{profile.name}</p>
                <p>{profile.town}</p>
              </div>
            </BrandPanel>
          }
        >
          <StatusChip
            className="self-start"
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
        </FamilyFrame>
        <p className="text-small text-ink-soft">{t("profile.hidden")}</p>
      </FamilyView>
    </Card>
  );
}

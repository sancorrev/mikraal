import { Smartphone } from "lucide-react";
import { shortDay } from "@/lib/activities/days";
import { forWhom, hoursOf, money, spanOf, taken } from "@/lib/activities/describe";
import { takesSignUps, type ActivityDraft } from "@/lib/activities/draft";
import type { Activity, ActivityDates, AuthorizationPreview, ManagesFor } from "@/lib/activities/types";
import { centsOf } from "@/lib/money";
import type { Resource } from "@/lib/resource";
import { AnswerChips } from "../AnswerChips";
import { Facts } from "../Facts";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { Notice } from "../Notice";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";

export type PreviewSide = "activity" | "authorization";

interface ActivityPreviewProps {
  draft: ActivityDraft;
  managesFor: ManagesFor;
  saved: Activity | undefined;
  side: PreviewSide;
  onSide: (side: PreviewSide) => void;
  /** Missing while there is not enough to write it. */
  authorization: { resource: Resource<AuthorizationPreview>; reload: () => void } | undefined;
}

/** The two things a family gets: the activity, as in its app, and the text it will sign. */
export function ActivityPreview({ draft, managesFor, saved, side, onSide, authorization }: ActivityPreviewProps) {
  const t = useTexts();
  if (draft.type === "council") {
    return (
      <Notice>
        <p>{t("activities.preview.council")}</p>
      </Notice>
    );
  }
  const hasSignUp = takesSignUps(draft);
  return (
    <FamilyView icon={Smartphone} title={t("activities.preview")}>
      {hasSignUp && (
        <AnswerChips
          label={t("activities.preview.which")}
          options={(["activity", "authorization"] as const).map((id) => ({ id, label: t(`activities.preview.${id}`) }))}
          value={side}
          onChange={onSide}
        />
      )}
      {hasSignUp && side === "authorization" ? (
        <FamilyFrame>
          {authorization ? (
            <ResourceView resource={authorization.resource} onRetry={authorization.reload}>
              {(preview) => <Authorization preview={preview} />}
            </ResourceView>
          ) : (
            <p>{t("activities.preview.missing")}</p>
          )}
        </FamilyFrame>
      ) : (
        <Seen draft={draft} managesFor={managesFor} saved={saved} />
      )}
    </FamilyView>
  );
}

/** As a guardian reads it, in the language of this person if the group has it. */
function Authorization({ preview: { texts } }: { preview: AuthorizationPreview }) {
  const locale = useTextsLocale();
  const text = texts.find(({ language }) => language === locale) ?? texts[0];
  return <p lang={text?.language} className="whitespace-pre-line">{text?.guardian}</p>;
}

/** While the end is not written, or makes no sense yet, it ends the day it starts. */
function datesOf({ startDate, startTime, endDate, endTime }: ActivityDraft): ActivityDates | undefined {
  if (!startDate) return undefined;
  return { startDate, startTime: startTime || undefined, endDate: endDate < startDate ? startDate : endDate, endTime: (startTime && endTime) || undefined };
}

function Seen({ draft, managesFor, saved }: Pick<ActivityPreviewProps, "draft" | "managesFor" | "saved">) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { type, title, description, whatToBring, place, isForAll, sectionIds, until, places } = draft;
  const dates = datesOf(draft);
  const known = [...managesFor.sections, ...(saved?.sections ?? [])];
  const chosen = [...sectionIds].flatMap((id) => known.find((one) => one.id === id) ?? []);
  const sections = forWhom(t, { type, allSections: isForAll, sections: chosen }, locale);
  const cents = centsOf(draft.price);
  const isWhole = isForAll || chosen.length > 0;
  const free = Number(places) - (saved?.signups ? taken(saved.signups) : 0);
  return (
    <FamilyFrame
      top={
        <div className="flex flex-col gap-2 bg-brand p-4 pt-6 text-on-brand">
          <p className="text-title">{title.trim() || t("activities.preview.noTitle")}</p>
          <p className="text-heading">{dates ? spanOf(t, dates, locale) : t("activities.preview.noDate")}</p>
          <p>
            {!isWhole
              ? t(`activities.type.${type}`)
              : type === "general"
                ? t("activities.preview.for", { sections })
                : t("activities.preview.of", { type: t(`activities.type.${type}`), sections })}
          </p>
        </div>
      }
    >
      <Facts
        facts={[
          ...(dates ? [{ label: t("activities.facts.hours"), value: hoursOf(t, dates, locale) }] : []),
          { label: t("activities.facts.place"), value: place.trim() || t("activities.facts.noPlace") },
        ]}
      />
      {takesSignUps(draft) && (
        <Facts
          size="narrow"
          facts={[
            ...(cents === undefined ? [] : [{ label: t("activities.facts.price"), value: money(t, cents, locale) }]),
            ...(until ? [{ label: t("activities.facts.until"), value: shortDay(until, locale) }] : []),
            ...(free > 0 ? [{ label: t("activities.places"), value: t("activities.facts.free", { count: free }) }] : []),
          ]}
        />
      )}
      {takesSignUps(draft) && Boolean(cents) && draft.parts.length > 0 && <p>{t("activities.preview.parts", { count: draft.parts.length })}</p>}
      {description.trim() && <p className="whitespace-pre-line">{description.trim()}</p>}
      {whatToBring.trim() && <Facts facts={[{ label: t("activities.about.bring"), value: <span className="whitespace-pre-line">{whatToBring.trim()}</span> }]} />}
      {!takesSignUps(draft) && <p className="text-strong">{t("activities.preview.noSignUp")}</p>}
    </FamilyFrame>
  );
}

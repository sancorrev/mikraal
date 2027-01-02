import { Paperclip, Smartphone } from "lucide-react";
import { shortDay } from "@/lib/activities/days";
import { hours, whom } from "@/lib/communication/describe";
import type { AnnouncementDraft } from "@/lib/communication/draft";
import type { WritesFor } from "@/lib/communication/types";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { useTexts, useTextsLocale } from "../Texts";

/** What a family will read, while it is written. */
export function AnnouncementView({ draft, sections }: { draft: AnnouncementDraft; sections: WritesFor["sections"] }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { title, date, startTime, endTime, place, text, files, isForAll, sectionIds, asksToConfirm } = draft;
  const isForSomebody = isForAll || sectionIds.size > 0;
  const hour = hours(t, { startTime: startTime || undefined, endTime: endTime || undefined });
  return (
    <FamilyView icon={Smartphone} title={t("board.view")}>
      <FamilyFrame>
        <div>
          <p className="text-strong">{title.trim() || t("board.view.noTitle")}</p>
          {isForSomebody && <p className="text-small text-ink-soft">{whom(t, { allSections: isForAll, sections: sections.filter(({ id }) => sectionIds.has(id)) }, locale)}</p>}
        </div>
        {(date || place.trim()) && (
          <div>
            {date && <p>{[shortDay(date, locale), hour && hour.charAt(0).toLocaleLowerCase(locale) + hour.slice(1)].filter(Boolean).join(", ")}</p>}
            {place.trim() && <p>{place.trim()}</p>}
          </div>
        )}
        {text.trim() && <p className="whitespace-pre-line">{text.trim()}</p>}
        {files.map(({ id, name }) => (
          <p key={id} className="flex items-start gap-2">
            <Paperclip aria-hidden="true" strokeWidth={1.75} className="h-lh w-icon-sm shrink-0 text-ink-soft" />
            <span className="min-w-0">{name}</span>
          </p>
        ))}
        {asksToConfirm && <p className="text-strong">{t("board.view.confirm")}</p>}
      </FamilyFrame>
      <p className="text-small text-ink-soft">{t("board.view.outside")}</p>
    </FamilyView>
  );
}

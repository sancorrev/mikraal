import { Calculator } from "lucide-react";
import { euros } from "@/lib/money";
import { dueDay, shareName } from "@/lib/payments/describe";
import type { FeePreview, FeeShare } from "@/lib/payments/types";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import type { FeePreviewState } from "./use-fee-preview";

/** How much each one would pay, and when, by how many siblings they have in the group. */
export function FeeShares({ preview: { isAsked, resource, reload } }: { preview: FeePreviewState }) {
  const t = useTexts();
  return (
    <FamilyView icon={Calculator} title={t("fees.preview")}>
      {isAsked ? (
        <ResourceView resource={resource} onRetry={reload}>
          {(preview) => <Shares preview={preview} />}
        </ResourceView>
      ) : (
        <p className="text-small text-ink-soft">{t("fees.preview.wait")}</p>
      )}
    </FamilyView>
  );
}

function Shares({ preview: { members, shares } }: { preview: FeePreview }) {
  const t = useTexts();
  return (
    <>
      <FamilyFrame>
        <div className="flex flex-col divide-y divide-line">
          {shares.map((share) => (
            <Share key={share.siblings} share={share} isOnly={shares.length === 1} />
          ))}
        </div>
      </FamilyFrame>
      <p className="text-small text-ink-soft">{t(members === 0 ? "fees.preview.nobody" : "fees.preview.note")}</p>
    </>
  );
}

function Share({ share, isOnly }: { share: FeeShare; isOnly: boolean }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { members, totalCents, instalments } = share;
  return (
    <div className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
      <p className="flex justify-between gap-3 text-strong">
        <span>{shareName(t, share, isOnly)}</span>
        <span className="tabular-nums">{euros(totalCents, locale)}</span>
      </p>
      {instalments.length > 1 && (
        <ul className="text-small text-ink-soft tabular-nums">
          {instalments.map(({ position, dueDate, amountCents }) => (
            <li key={position} className="flex justify-between gap-3">
              <span>{dueDay(dueDate, locale)}</span>
              <span>{euros(amountCents, locale)}</span>
            </li>
          ))}
        </ul>
      )}
      {!isOnly && <p className="text-small text-ink-soft">{members === 1 ? t("fees.share.count.one") : t("fees.share.count.many", { count: members })}</p>}
    </div>
  );
}

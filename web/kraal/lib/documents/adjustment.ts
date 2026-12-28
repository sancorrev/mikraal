import type { Adjustment, DocumentContent } from "./types";

export interface AdjustmentDraft {
  /** The pages that stay, among those sent. */
  kept: ReadonlySet<string>;
  expiresOn: string;
  familyMessage: string;
}

export const startingAdjustment = ({ files, expiresOn }: DocumentContent): AdjustmentDraft => ({
  kept: new Set(files.map(({ id }) => id)),
  expiresOn: expiresOn ?? "",
  familyMessage: "",
});

export type AdjustmentGap = "no-files" | "no-date" | "no-change";

/** What is missing to send it. Without any correction it is not an adjustment: that is approving it as it came. */
export function adjustmentGap({ files, expiresOn }: DocumentContent, draft: AdjustmentDraft): AdjustmentGap | undefined {
  if (draft.kept.size === 0) return "no-files";
  if (expiresOn && !draft.expiresOn) return "no-date";
  return draft.kept.size === files.length && draft.expiresOn === (expiresOn ?? "") ? "no-change" : undefined;
}

/** In the order they were sent, whatever the order they were marked in. */
export function adjustmentOf({ files }: DocumentContent, { kept, expiresOn, familyMessage }: AdjustmentDraft): Adjustment {
  const message = familyMessage.trim();
  return {
    fileIds: files.map(({ id }) => id).filter((id) => kept.has(id)),
    ...(expiresOn && { expiresOn }),
    ...(message && { familyMessage: message }),
  };
}

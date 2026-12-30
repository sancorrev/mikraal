"use client";

import { useRef, useState } from "react";
import { treasury } from "@/lib/payments";
import { discountGap, percentWritten } from "@/lib/payments/discount-draft";
import type { SiblingDiscount } from "@/lib/payments/types";
import { useAction } from "@/lib/use-action";
import { FormPanel } from "../FormPanel";
import { ProblemText } from "../ProblemText";
import { ShortField } from "../ShortField";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

/** What is taken off for siblings, in the fees that have it. */
export function DiscountForm({ discount, onSaved }: { discount: SiblingDiscount; onSaved: () => void }) {
  const t = useTexts();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState({ two: String(discount.twoPercent), three: String(discount.threeOrMorePercent) });
  const [missing, setMissing] = useState<ReturnType<typeof discountGap>>();
  const saving = useAction(async () => {
    await treasury.changeDiscount({ twoPercent: percentWritten(draft.two)!, threeOrMorePercent: percentWritten(draft.three)! });
    onSaved();
  });
  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part });
    setMissing(undefined);
  };
  const missingIn = (field: "two" | "three") => (missing?.field === field ? t(missing.gap === "order" ? "treasury.discount.order" : "treasury.discount.range") : undefined);

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const gap = discountGap(draft);
        setMissing(gap);
        if (gap) form.current?.querySelector<HTMLElement>(`[data-field="${gap.field}"] input`)?.focus();
        else void saving.run();
      }}
    >
      <FormPanel>
        <div className="flex flex-col gap-1">
          <h2 className="text-strong">{t("treasury.discount.title")}</h2>
          <p className="text-small text-ink-soft">{t("treasury.discount.text")}</p>
        </div>
        <div className="grid gap-4 tablet:grid-cols-2">
          <ShortField field="two" label={t("treasury.discount.two")} inputMode="numeric" value={draft.two} isRequired missing={missingIn("two")} onChange={(two) => change({ two })} />
          <ShortField field="three" label={t("treasury.discount.three")} inputMode="numeric" value={draft.three} isRequired missing={missingIn("three")} onChange={(three) => change({ three })} />
        </div>
        <Button type="submit" className="self-start" aria-disabled={saving.isBusy}>
          {t(saving.isBusy ? "common.busy" : "treasury.discount.save")}
        </Button>
        <ProblemText problem={saving.problem} />
      </FormPanel>
    </form>
  );
}

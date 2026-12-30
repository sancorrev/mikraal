"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { choicesOf } from "@/lib/choices";
import { fees, payments, treasury } from "@/lib/payments";
import { EMPTY_FEE, feeGap, newFeeOf, termsOf, type FeeDraft, type MissingInFee } from "@/lib/payments/fee-draft";
import { FEES, feeHref, PAYMENTS } from "@/lib/payments/routes";
import type { SiblingDiscount } from "@/lib/payments/types";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { useDraft } from "../frame/Drafts";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ProblemText } from "../ProblemText";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { FeeFields, type SectionChoice } from "./FeeFields";
import { FeeShares } from "./FeeShares";
import { useFeePreview } from "./use-fee-preview";

/** The sections are the ones that have somebody: the treasury is given no other list of them. */
const loadForm = async (signal: AbortSignal) => {
  const [members, { siblingDiscount }] = await Promise.all([payments.members(signal), treasury.current(signal)]);
  return { sections: choicesOf(members.map(({ section }) => section)), siblingDiscount };
};

export function NewFeePage() {
  const t = useTexts();
  const [form, reload] = useResource(loadForm);
  return (
    <KraalPage title={t("fees.new")} trail={[{ label: t("nav.payments"), href: PAYMENTS }, { label: t("fees.title"), href: FEES }]}>
      <ResourceView resource={form} onRetry={reload}>
        {(data) => <Editor {...data} />}
      </ResourceView>
    </KraalPage>
  );
}

/** What is written at the left and, at the right all the time, what each one would pay: the server works it out. */
function Editor({ sections, siblingDiscount }: { sections: readonly SectionChoice[]; siblingDiscount: SiblingDiscount }) {
  const t = useTexts();
  const router = useRouter();
  const today = useToday();
  const form = useRef<HTMLFormElement>(null);
  const [written, setWritten] = useDraft<FeeDraft>("fee:new");
  const [wasKept, setWasKept] = useState(written !== undefined);
  const [missing, setMissing] = useState<MissingInFee>();
  // One for each thing that is written: sending it again, or after losing the answer, makes one.
  const [id, setId] = useState(() => uuidv7());
  const draft = written ?? EMPTY_FEE;
  const preview = useFeePreview(termsOf(draft, today));

  const change = (part: Partial<FeeDraft>) => {
    setWritten({ ...draft, ...part });
    setId(uuidv7());
    setMissing(undefined);
  };
  const forget = () => {
    setWritten(undefined);
    setWasKept(false);
    setMissing(undefined);
  };
  const creating = useAction(async () => {
    const { id: made } = await fees.create(newFeeOf(id, draft, today));
    forget();
    router.replace(feeHref(made));
  });

  function create() {
    const gap = feeGap(draft, today);
    setMissing(gap);
    if (gap) form.current?.querySelector<HTMLElement>(`[data-field="${gap.field}"] :is(input, button[role=checkbox])`)?.focus();
    else void creating.run();
  }

  const members = preview.current?.members;
  const label = !members ? t("fees.form.create") : members === 1 ? t("fees.form.create.one") : t("fees.form.create.many", { count: members });
  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <PageLayout
        actions={
          <>
            <FeeShares preview={preview} />
            <Button type="submit" variant="primary" size="lg" aria-disabled={creating.isBusy}>
              {creating.isBusy ? t("common.busy") : label}
            </Button>
            <Button
              size="lg"
              onClick={() => {
                forget();
                router.push(FEES);
              }}
            >
              {t("common.cancel")}
            </Button>
            <ProblemText problem={creating.problem} />
          </>
        }
      >
        {wasKept && (
          <Notice
            action={
              <Button size="sm" onClick={forget}>
                {t("fees.form.discard")}
              </Button>
            }
          >
            <p>{t("fees.form.kept")}</p>
          </Notice>
        )}
        <FeeFields draft={draft} onChange={change} missing={missing} sections={sections} siblingDiscount={siblingDiscount} parts={preview.current?.shares[0]?.instalments} />
      </PageLayout>
    </form>
  );
}

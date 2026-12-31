import { Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Choice } from "@/lib/choices";
import { centsOf, euros } from "@/lib/money";
import { orders } from "@/lib/orders";
import { changeOf, draftOf, emptyDraft, newOrderFormOf, orderFormGap, rebased, type MissingInOrderForm, type OrderFormDraft } from "@/lib/orders/draft";
import { orderFormHref, ORDERS } from "@/lib/orders/routes";
import type { OrderForm } from "@/lib/orders/types";
import { dueDay } from "@/lib/payments/describe";
import { decide, Overtaken } from "@/lib/requests/overtaken";
import { useAction } from "@/lib/use-action";
import { uuidv7 } from "@/lib/uuid";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { useDraft } from "../frame/Drafts";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ProblemText } from "../ProblemText";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { OrderFormFields } from "./OrderFormFields";

interface OrderFormEditorProps {
  sections: readonly Choice[];
  /** Missing for a new one. */
  loaded?: OrderForm;
}

const CHANGED: ReadonlySet<string> = new Set(["order-form-changed"]);

/** What is written at the left and, at the right all the time, how the families see it. */
export function OrderFormEditor({ sections, loaded }: OrderFormEditorProps) {
  const t = useTexts();
  const router = useRouter();
  const today = useToday();
  const form = useRef<HTMLFormElement>(null);
  const [saved, setSaved] = useState(loaded);
  const [written, setWritten] = useDraft<OrderFormDraft>(`order-form:${saved?.id ?? "new"}`);
  const [wasKept, setWasKept] = useState(written !== undefined);
  const [missing, setMissing] = useState<MissingInOrderForm>();
  const [overtaken, setOvertaken] = useState<string>();
  // One for each thing that is written: sending it again, or after losing the answer, makes one.
  const [id, setId] = useState(() => uuidv7());
  const [empty] = useState(emptyDraft);
  const before = saved && draftOf(saved);
  const draft = written ?? before ?? empty;

  const change = (part: Partial<OrderFormDraft>) => {
    setWritten({ ...draft, ...part });
    setId(uuidv7());
    setMissing(undefined);
  };
  const forget = () => {
    setWritten(undefined);
    setWasKept(false);
    setMissing(undefined);
  };
  const saving = useAction(async () => {
    try {
      let made: OrderForm | undefined;
      await decide(
        async () => void (made = saved ? await orders.change(saved.id, changeOf(saved.version, draft)) : await orders.create(newOrderFormOf(id, draft))),
        async () => t("orders.edit.overtaken"),
        CHANGED,
      );
      forget();
      router.replace(orderFormHref(made!.id));
    } catch (error) {
      if (!(error instanceof Overtaken)) throw error;
      setOvertaken(error.what);
    }
  });
  /** Over how it is now: what was written here stays. */
  const goOn = useAction(async () => {
    const { form: now } = await orders.one(saved!.id, new AbortController().signal);
    setOvertaken(undefined);
    setWritten(rebased(draft, before!, draftOf(now)));
    setSaved(now);
  });

  function save() {
    const gap = orderFormGap(draft, today, before);
    setMissing(gap);
    if (gap) form.current?.querySelector<HTMLElement>(`[data-field="${gap.field}"] :is(input, button[role=checkbox])`)?.focus();
    else void saving.run();
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!overtaken) save();
      }}
    >
      <PageLayout
        actions={
          <>
            <AsSeen draft={draft} />
            {overtaken ? (
              <Notice
                role="alert"
                tone="attention"
                action={
                  <Button size="sm" aria-disabled={goOn.isBusy} onClick={() => void goOn.run()}>
                    {t("review.continue")}
                  </Button>
                }
              >
                <p>{overtaken}</p>
              </Notice>
            ) : (
              <>
                <Button type="submit" variant="primary" size="lg" aria-disabled={saving.isBusy}>
                  {t(saving.isBusy ? "common.busy" : saved ? "orders.edit.save" : "orders.form.open")}
                </Button>
                <Button
                  size="lg"
                  onClick={() => {
                    forget();
                    router.push(saved ? orderFormHref(saved.id) : ORDERS);
                  }}
                >
                  {t("common.cancel")}
                </Button>
              </>
            )}
            <ProblemText problem={goOn.problem ?? saving.problem} />
          </>
        }
      >
        {wasKept && (
          <Notice
            action={
              <Button size="sm" onClick={forget}>
                {t("activities.form.discard")}
              </Button>
            }
          >
            <p>{t("orders.form.kept")}</p>
          </Notice>
        )}
        {saved && saved.orders > 0 && <p className="text-small text-ink-soft">{t("orders.edit.keeps")}</p>}
        <OrderFormFields draft={draft} onChange={change} missing={missing} sections={sections} />
      </PageLayout>
    </form>
  );
}

/** With its name in the app, and only what is already written. */
function AsSeen({ draft: { title, description, orderBy, items } }: { draft: OrderFormDraft }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const named = items.filter(({ name }) => name.trim());
  return (
    <FamilyView icon={Smartphone} title={t("orders.preview")}>
      <FamilyFrame>
        <div>
          <p className="text-strong">{title.trim() || t("orders.preview.noTitle")}</p>
          {orderBy && <p className="text-small text-ink-soft">{t("orders.preview.until", { date: dueDay(orderBy, locale) })}</p>}
        </div>
        {description.trim() && <p className="whitespace-pre-line">{description.trim()}</p>}
        {named.length > 0 && (
          <ul className="flex flex-col divide-y divide-line">
            {named.map(({ id, name, price }) => {
              const cents = centsOf(price);
              return (
                <li key={id} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
                  <span className="min-w-0">{name.trim()}</span>
                  {Boolean(cents) && <span className="whitespace-nowrap text-strong tabular-nums">{euros(cents!, locale)}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </FamilyFrame>
      <p className="text-small text-ink-soft">{t("orders.preview.note")}</p>
    </FamilyView>
  );
}

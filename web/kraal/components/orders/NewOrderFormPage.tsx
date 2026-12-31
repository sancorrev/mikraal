"use client";

import { ORDERS } from "@/lib/orders/routes";
import { choicesOf } from "@/lib/choices";
import { payments, treasury } from "@/lib/payments";
import { ACCOUNT, PAYMENTS } from "@/lib/payments/routes";
import { useResource } from "@/lib/use-resource";
import Link from "next/link";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { OrderFormEditor } from "./OrderFormEditor";

/** The sections are the ones that have somebody: the treasury is given no other list of them. */
export const loadSections = async (signal: AbortSignal) => choicesOf((await payments.members(signal)).map(({ section }) => section));

const load = async (signal: AbortSignal) => {
  const [sections, { account }] = await Promise.all([loadSections(signal), treasury.current(signal)]);
  return { sections, hasAccount: account !== undefined };
};

export function NewOrderFormPage() {
  const t = useTexts();
  const [data, reload] = useResource(load);
  return (
    <KraalPage title={t("orders.new")} trail={[{ label: t("nav.payments"), href: PAYMENTS }, { label: t("orders.title"), href: ORDERS }]}>
      <ResourceView resource={data} onRetry={reload}>
        {({ sections, hasAccount }) =>
          hasAccount ? (
            <OrderFormEditor sections={sections} />
          ) : (
            <Notice
              tone="attention"
              action={
                <Button asChild size="sm">
                  <Link href={ACCOUNT}>{t("payments.noAccount.add")}</Link>
                </Button>
              }
            >
              <p>{t("payments.noAccount")}</p>
            </Notice>
          )
        }
      </ResourceView>
    </KraalPage>
  );
}

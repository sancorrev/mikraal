"use client";

import Link from "next/link";
import { useCallback } from "react";
import { orders } from "@/lib/orders";
import { orderFormHref, ORDERS } from "@/lib/orders/routes";
import { PAYMENTS } from "@/lib/payments/routes";
import { useResource } from "@/lib/use-resource";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { loadSections } from "./NewOrderFormPage";
import { OrderFormEditor } from "./OrderFormEditor";

export function EditOrderFormPage({ id }: { id: string }) {
  const t = useTexts();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [sections, { form }] = await Promise.all([loadSections(signal), orders.one(id, signal)]);
      // One of its sections may have nobody now: it is not lost by editing.
      const all = new Map([...form.sections, ...sections].map((section) => [section.id, section]));
      return { form, sections: [...all.values()].sort((a, b) => a.name.localeCompare(b.name)) };
    },
    [id],
  );
  const [data, reload] = useResource(load);
  return (
    <KraalPage
      title={data.status === "ready" ? data.data.form.title : t("orders.form")}
      trail={[{ label: t("nav.payments"), href: PAYMENTS }, { label: t("orders.title"), href: ORDERS }]}
    >
      <ResourceView resource={data} onRetry={reload}>
        {({ form, sections }) =>
          form.status === "active" ? (
            <OrderFormEditor sections={sections} loaded={form} />
          ) : (
            <Notice
              action={
                <Button asChild size="sm">
                  <Link href={orderFormHref(id)}>{t("orders.see")}</Link>
                </Button>
              }
            >
              <p>{t("errors.order-form-closed")}</p>
            </Notice>
          )
        }
      </ResourceView>
    </KraalPage>
  );
}

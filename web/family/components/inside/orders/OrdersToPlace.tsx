"use client";

import { useLocale, useT } from "@/components/Locale";
import { ordersApi } from "@/lib/orders/client";
import { worthShowing } from "@/lib/orders/describe";
import { formPlace } from "@/lib/orders/places";
import type { OrderForm } from "@/lib/orders/types";
import { dayOnly } from "@/lib/payments/describe";
import { useInside } from "../InsideProvider";
import { AreaFailed, Row, Section } from "../pieces";
import { useLoaded } from "../useLoaded";
import p from "../payments/payments.module.css";
import u from "../inside.module.css";

/** Asked for apart: if it fails, the payments are seen all the same. */
export function useOrderForms() {
  const { group } = useInside();
  return useLoaded("order-forms", async (): Promise<OrderForm[]> => (group ? ordersApi.forms() : []), { watch: true });
}

/** 39 · What can be ordered, at the end and without colour: nobody owes it. */
export function OrdersToPlace({ of, person }: { of: ReturnType<typeof useOrderForms>; person?: string }) {
  const t = useT();
  const locale = useLocale();
  if (!of.data) return of.error === undefined ? null : <AreaFailed title={t("orders.failed")} retry={of.reload} busy={of.loading} />;
  const forms = worthShowing(of.data, person);
  if (forms.length === 0) return null;
  return (
    <Section title={t("orders.title")} className={p.closer}>
      <p className={u.help17}>{t("orders.help")}</p>
      <ul className={p.plain}>
        {forms.map(({ id, title, open, orderBy }) => (
          <li key={id}><Row href={formPlace(id)} plain title={title} detail={open ? t("orders.until", { date: dayOnly(locale, orderBy) }) : t("orders.over")} /></li>
        ))}
      </ul>
    </Section>
  );
}

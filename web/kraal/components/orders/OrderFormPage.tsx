"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { fullDate } from "@/lib/dates";
import { euros } from "@/lib/money";
import { orders } from "@/lib/orders";
import { unitsByItem } from "@/lib/orders/describe";
import { editOrderFormHref, ORDERS } from "@/lib/orders/routes";
import type { Order, OrderForm, OrderFormDetail } from "@/lib/orders/types";
import { percentOf, whomOf } from "@/lib/payments/describe";
import { controlHref, PAYMENTS } from "@/lib/payments/routes";
import { useResource } from "@/lib/use-resource";
import { BrandPanel } from "../BrandPanel";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { PageLayout } from "../PageLayout";
import { PanelLinks } from "../payments/PanelLinks";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { CloseOrderForm } from "./CloseOrderForm";
import { OrdersTable } from "./OrdersTable";

interface Loaded extends OrderFormDetail {
  orders: Order[];
}

/** One order form: what has to be bought, how much is paid and who ordered what. */
export function OrderFormPage({ id }: { id: string }) {
  const t = useTexts();
  const load = useCallback(
    async (signal: AbortSignal): Promise<Loaded> => {
      const [detail, all] = await Promise.all([orders.one(id, signal), orders.orders(id, signal)]);
      return { ...detail, orders: all };
    },
    [id],
  );
  const [loaded, reload] = useResource(load);
  return (
    <KraalPage
      title={loaded.status === "ready" ? loaded.data.form.title : t("orders.form")}
      trail={[{ label: t("nav.payments"), href: PAYMENTS }, { label: t("orders.title"), href: ORDERS }]}
    >
      <ResourceView resource={loaded} onRetry={reload}>
        {(data) => <Content {...data} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

function Content({ form, units, orders: all, onChanged }: Loaded & { onChanged: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const [isClosing, setIsClosing] = useState(false);
  const [done, setDone] = useState<string>();
  return (
    <>
      <PageLayout
        summary={
          <>
            <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
              <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
                <p className="text-title tabular-nums">{form.orders}</p>
                <p>{t(form.orders === 1 ? "orders.whoOrdered.one" : "orders.whoOrdered.many")}</p>
              </div>
            </BrandPanel>
            <ToBuy units={units} />
          </>
        }
        actions={<Conditions form={form} onClose={() => setIsClosing(true)} />}
      >
        <DoneNotice text={done} />
        <Section level={2} title={t("orders.paid")} note={t("fees.percent", { percent: percentOf(form) })}>
          <p>
            <span className="text-heading tabular-nums">{euros(form.paidCents, locale)}</span>{" "}
            <span className="text-ink-soft tabular-nums">{t("fees.collected.outOf", { asked: euros(form.askedCents, locale) })}</span>
          </p>
          <Meter value={form.paidCents} max={form.askedCents} tone="settled" />
          {form.orders > 0 && <PanelLinks links={[{ label: t("control.title"), href: controlHref(form.id) }]} />}
        </Section>
        <OrdersTable formId={form.id} orders={all} onChanged={onChanged} />
      </PageLayout>
      <ReviewDialog isOpen={isClosing} onOpenChange={setIsClosing}>
        <CloseOrderForm
          form={form}
          onDone={(text) => {
            setIsClosing(false);
            setDone(text);
            onChanged();
          }}
        />
      </ReviewDialog>
    </>
  );
}

/** How many of each thing and size, without what was cancelled. */
function ToBuy({ units }: Pick<OrderFormDetail, "units">) {
  const t = useTexts();
  const items = unitsByItem(units);
  const count = items.reduce((sum, { quantity }) => sum + quantity, 0);
  return (
    <Section level={2} title={t("orders.units")} note={count === 1 ? t("orders.units.one") : t("orders.units.many", { count })}>
      {items.length === 0 ? (
        <p className="text-ink-soft">{t("orders.units.none")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {items.map(({ itemId, name, quantity, sizes }) => (
            <li key={itemId} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
              <p className="flex justify-between gap-3 text-strong">
                <span className="min-w-0 wrap-anywhere">{name}</span>
                <span className="tabular-nums">{quantity}</span>
              </p>
              {sizes.length > 0 && (
                <p className="flex flex-wrap gap-x-4 text-small text-ink-soft tabular-nums">
                  {sizes.map((one) => (
                    <span key={one.size}>
                      {one.size}: <span className="text-small-strong text-ink">{one.quantity}</span>
                    </span>
                  ))}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Conditions({ form, onClose }: { form: OrderForm; onClose: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const until = (day: string) => t("fees.until", { date: fullDate(day, timeZone, locale) });
  const isActive = form.status === "active";
  return (
    <Section level={2} title={t("orders.conditions")}>
      <Facts
        size="lines"
        facts={[
          { label: t("orders.orderBy"), value: isActive ? until(form.orderBy) : t("orders.closed") },
          { label: t("orders.payBy"), value: until(form.payBy) },
          { label: t("fees.whom"), value: whomOf(t, form, locale) },
        ]}
      />
      {form.description && <p className="whitespace-pre-line wrap-anywhere">{form.description}</p>}
      {isActive && (
        <>
          <Button asChild>
            <Link href={editOrderFormHref(form.id)}>
              <Pencil aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
              {t("orders.edit")}
            </Link>
          </Button>
          <Button onClick={onClose}>{t("orders.close")}</Button>
        </>
      )}
    </Section>
  );
}

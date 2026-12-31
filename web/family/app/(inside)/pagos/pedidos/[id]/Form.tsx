"use client";

import Link from "next/link";
import { Top } from "@/components/inside/activities/pieces";
import { Initial, Row, Section, Title } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink, Icon } from "@/components/ui";
import { todayIn } from "@/lib/activities/days";
import { price } from "@/lib/activities/describe";
import { ordersApi } from "@/lib/orders/client";
import { lineText, orderStateText, waitsForTransfer } from "@/lib/orders/describe";
import { orderingPlace } from "@/lib/orders/places";
import type { Order, OrderForm, OrderMember } from "@/lib/orders/types";
import { fullDay, whose } from "@/lib/payments/describe";
import { paymentPlace, PAYMENTS } from "@/lib/payments/places";
import a from "@/components/inside/activities/activities.module.css";
import o from "@/components/inside/orders/orders.module.css";
import p from "@/components/inside/payments/payments.module.css";
import u from "@/components/inside/inside.module.css";

const TOP = { href: PAYMENTS, label: "payments.back", back: true } as const;

/** 49 · Something the group offers to order: what there is, and the order of each one of mine. */
export function Form({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const { data: form, error, loading, at, reload } = useLoaded(id, () => ordersApi.form(id), { watch: true });
  if (!form) {
    return (
      <main className={u.page} aria-busy={loading}>
        <Top {...TOP} name={t("payments.title")}>{null}</Top>
        {error === undefined || loading ? <Loading like="card" /> : <LoadFailed error={error} retry={reload} messages={{ "not-found": "orders.gone", "missing-right": "orders.gone" }} />}
      </main>
    );
  }
  const waiting = form.members.filter(waitsForTransfer);
  const only = waiting.length === 1 ? waiting[0] : undefined;
  return (
    <main className={u.page} aria-busy={loading}>
      <Top {...TOP} name={t("payments.title")}>
        <div className={p.heading}>
          <Title as="h1" size={44}>{form.title}</Title>
          {form.open
            ? <p className={a.strong}>{t("orders.canUntil", { date: fullDay(locale, form.orderBy) })}</p>
            : <p className={a.sign}><Icon name="lock" /><span>{t("orders.closed")}</span></p>}
        </div>
      </Top>
      <div className={[u.margin, a.body].join(" ")}>
        <Staleness at={at} error={error} />
        {form.open && form.description && <p className={a.said}>{form.description}</p>}
        <ul className={a.rows}>
          {form.members.map((m) => <li key={m.member.id}>{m.order ? <Ordered form={form} member={m} order={m.order} pays={waiting.length > 1 && waitsForTransfer(m)} /> : <ToOrder form={form} member={m} />}</li>)}
        </ul>
        {form.open && (
          <Section title={t("orders.whatThereIs")}>
            <ul className={o.lines}>{form.items.map((i) => <li key={i.id}><span>{i.name}</span><b>{price(locale, i.priceCents)}</b></li>)}</ul>
          </Section>
        )}
      </div>
      {only && (
        <div className={a.foot}>
          <ButtonLink href={paymentPlace(only.order.paymentId)} arrow>{t(only.member.isMe ? "orders.payMine" : "orders.pay", { name: only.member.name })}</ButtonLink>
        </div>
      )}
    </main>
  );
}

function ToOrder({ form, member: { member } }: { form: OrderForm; member: OrderMember }) {
  const t = useT();
  return (
    <Row
      href={orderingPlace(form.id, member.id)}
      lead={<Initial>{member.name.charAt(0)}</Initial>}
      title={member.isMe ? t("orders.orderMe") : t("orders.orderFor", { name: member.name })}
      detail={t(member.isMe ? "orders.nothingYetMe" : "orders.nothingYet")}
    />
  );
}

/** `pays`, more than one waits to be paid: each one says so by its side. */
function Ordered({ form, member: m, order, pays }: { form: OrderForm; member: OrderMember; order: Order; pays: boolean }) {
  const t = useT();
  const locale = useLocale();
  const { member } = m;
  return (
    <div className={a.card}>
      <div className={a.fact}>
        <Initial white>{member.name.charAt(0)}</Initial>
        <div className={a.text}>
          <h2 className={a.semibold}>{whose(t, m)}</h2>
          <p className={o.soft}>{orderStateText(t, locale, order, form.payBy, todayIn())}</p>
        </div>
      </div>
      <ul className={o.lines}>
        {order.lines.map((l) => <li key={`${l.itemId}/${l.size}`}><span>{lineText(t, l)}</span><b>{price(locale, l.quantity * l.priceCents)}</b></li>)}
        <li className={o.sum}><b>{t("orders.total")}</b><b>{price(locale, order.totalCents)}</b></li>
      </ul>
      {(pays || order.paymentStatus === "rejected") && (
        <Link href={paymentPlace(order.paymentId)} className={a.link}>{pays ? t(member.isMe ? "orders.payMine" : "orders.pay", { name: member.name }) : t("proof.seePayment")}</Link>
      )}
      {order.canChange && (
        <Link href={orderingPlace(form.id, member.id)} className={a.link} aria-label={t(member.isMe ? "orders.changeMine" : "orders.changeOf", { name: member.name })}>{t("orders.change")}</Link>
      )}
    </div>
  );
}

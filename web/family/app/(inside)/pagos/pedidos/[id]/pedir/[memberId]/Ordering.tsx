"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { OptionGroup } from "@/components/controls";
import { Bar, Facts } from "@/components/inside/activities/pieces";
import { Title } from "@/components/inside/pieces";
import { SentPage } from "@/components/inside/SentPage";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Icon, Notice } from "@/components/ui";
import { price } from "@/lib/activities/describe";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { ordersApi } from "@/lib/orders/client";
import { orderedText } from "@/lib/orders/describe";
import { added, canAdd, choicesOf, choosable, counted, draftOf, linesOfItem, sized, sizesLeft, stillOffered, totalOf, withoutSize, type OrderDraft } from "@/lib/orders/draft";
import { formPlace, orderingPlace } from "@/lib/orders/places";
import type { OrderForm, OrderItem, OrderMember } from "@/lib/orders/types";
import { dayOnly, whose } from "@/lib/payments/describe";
import { paymentPlace } from "@/lib/payments/places";
import { useStepNav } from "@/lib/step-nav";
import { uuidv7 } from "@/lib/uuid";
import a from "@/components/inside/activities/activities.module.css";
import o from "@/components/inside/orders/orders.module.css";
import u from "@/components/inside/inside.module.css";

/** Nothing was done, and there is something else to look at. */
const OVER: Partial<Record<string, readonly [MessageKey, MessageKey]>> = {
  "order-exists": ["order.exists", "order.existsHelp"],
  "order-form-closed": ["orders.closed", "order.closedHelp"],
  "order-changed": ["order.notNow", "order.changedHelp"],
  "order-not-editable": ["order.notNow", "order.changedHelp"],
  "not-found": ["order.notNow", "order.closedHelp"],
  "missing-right": ["order.notNow", "sign.rightLost"],
  "group-account-missing": ["payment.noAccount", "payment.noAccountHelp"],
};
const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : "server");

/** 50 and 51 · What is ordered for one person, or changing it while it can be. */
export function Ordering({ id, memberId }: { id: string; memberId: string }) {
  const t = useT();
  const { data: form, error, loading, reload, replace } = useLoaded(id, () => ordersApi.form(id));
  const [over, setOver] = useState<readonly [MessageKey, MessageKey]>();
  const [done, setDone] = useState<"placed" | "changed">();
  const place = formPlace(id);
  if (!form) {
    return (
      <main className={u.page} aria-busy={loading}>
        <div className={u.closeOnly}><Bar href={place} name="" /></div>
        {error === undefined || loading ? <Loading like="card" /> : <LoadFailed error={error} retry={reload} messages={{ "not-found": "orders.gone", "missing-right": "orders.gone" }} />}
      </main>
    );
  }
  const member = form.members.find((m) => m.member.id === memberId);
  if (done && member?.order) return <Done form={form} member={member as Required<OrderMember>} as={done} />;
  const cannot = over ?? (!form.open || !member ? OVER["order-form-closed"] : member.order && !member.order.canChange ? OVER["order-not-editable"] : undefined);
  if (cannot || !member) {
    const [title, help] = cannot ?? OVER["order-form-closed"]!;
    return (
      <main className={u.page}>
        <div className={a.form}>
          <Bar href={place} name={form.title} />
          <Title as="h1" size={44}>{t(title)}</Title>
          <p>{t(help)}</p>
        </div>
        <div className={a.foot}><ButtonLink href={place} center>{t("order.see")}</ButtonLink></div>
      </main>
    );
  }
  return (
    <Choosing
      form={form}
      member={member}
      onSent={(now) => {
        setDone(member.order ? "changed" : "placed");
        replace(now);
      }}
      onForm={replace}
      onOver={setOver}
    />
  );
}

interface ChoosingProps {
  form: OrderForm;
  member: OrderMember;
  onSent: (form: OrderForm) => void;
  /** What the group offers is not what was on screen. */
  onForm: (form: OrderForm) => void;
  onOver: (why: readonly [MessageKey, MessageKey]) => void;
}

function Choosing({ form, member: { member, order }, onSent, onForm, onOver }: ChoosingProps) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const online = useOnline();
  const items = choosable(form.items, order);
  const [draft, setDraft] = useState<OrderDraft>(() => draftOf(order));
  // The same order when trying again; another one if what is in it changes.
  const [newId, setNewId] = useState(() => uuidv7());
  const [error, setError] = useState<string>();
  const [cancelling, setCancelling] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const place = formPlace(form.id);
  const total = totalOf(draft, items);
  const { name, isMe } = member;

  const change = (next: OrderDraft) => {
    setDraft(next);
    setNewId(uuidv7());
    setError(undefined);
  };
  const run = async (what: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      return await what();
    } catch (e) {
      const code = codeOf(e);
      const why = OVER[code];
      if (why) return onOver(why);
      if (code === "order-form-changed") {
        try {
          const now = await ordersApi.form(form.id);
          setDraft(stillOffered(draft, choosable(now.items, now.members.find((m) => m.member.id === member.id)?.order)));
          setNewId(uuidv7());
          onForm(now);
          setError(t("order.formChanged"));
        } catch (again) {
          setError(t(errorMessage(again)));
        }
      } else setError(t(errorMessage(e)));
    }
    setSending(false);
    busy.current = false;
  };
  const send = () => {
    const unsized = withoutSize(draft, items);
    if (unsized) return setError(t("order.noSize", { name: items.find((i) => i.id === unsized.itemId)!.name }));
    const what = { lines: choicesOf(draft), totalCents: total };
    void run(async () => onSent(order ? await ordersApi.change(order.id, { version: order.version, ...what }) : await ordersApi.place(form.id, { id: newId, memberId: member.id, ...what })));
  };

  if (cancelling && order) {
    return (
      <main className={u.page}>
        <div className={a.form}>
          <Bar href={place} name={form.title} />
          <Title as="h1" size={44}>{t(isMe ? "order.cancelTitleMe" : "order.cancelTitle", { name })}</Title>
          <Facts
            facts={[
              { icon: "euro", text: t("order.cancelNotPaid", { amount: price(locale, order.totalCents) }) },
              { icon: "again", text: t("order.cancelAgain", { date: dayOnly(locale, form.orderBy) }) },
            ]}
          />
        </div>
        <div className={a.foot}>
          {!online && <Notice>{t("order.offline")}</Notice>}
          {error && <Notice>{error}</Notice>}
          <Button
            kind={online ? "primary" : "disabled"}
            center
            aria-busy={sending}
            onClick={() => void run(async () => {
              await ordersApi.cancel(order.id);
              nav.land(place);
            })}
          >
            {t(sending ? "common.busy" : "order.cancel")}
          </Button>
          <Button kind="quiet" center onClick={() => setCancelling(false)}>{t("cancel.keep")}</Button>
        </div>
      </main>
    );
  }
  const title = order ? (isMe ? "order.changeMine" : "order.changeOf") : isMe ? "order.titleMe" : "order.titleFor";
  return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href={place} name={form.title} />
        <Title as="h1" size={44}>{t(title, { name })}</Title>
        <ul className={o.items}>{items.map((i) => <Item key={i.id} item={i} items={items} draft={draft} onChange={change} />)}</ul>
        {order && (
          <button type="button" className={a.link} onClick={() => { setError(undefined); setCancelling(true); }}>
            <Icon name="close" size={20} /><span>{t("order.cancel")}</span>
          </button>
        )}
      </div>
      <div className={a.foot}>
        {!online && <Notice>{t("order.offline")}</Notice>}
        {error && <Notice>{error}</Notice>}
        <div className={o.footTotal} role="status">
          <span className={o.soft}>{total > 0 ? t("order.payUntil", { date: dayOnly(locale, form.payBy) }) : t("order.choose")}</span>
          <Title as="b" size={34}>{price(locale, total)}</Title>
        </div>
        <Button kind={total > 0 && online ? "primary" : "disabled"} arrow aria-busy={sending} onClick={send}>{t(sending ? "common.busy" : order ? "order.save" : "order.place")}</Button>
      </div>
    </main>
  );
}

/** How many and, once there is one, of which size. Another size is another line of the same thing. */
function Item({ item, items, draft, onChange }: { item: OrderItem; items: readonly OrderItem[]; draft: OrderDraft; onChange: (draft: OrderDraft) => void }) {
  const t = useT();
  const locale = useLocale();
  const { id, name, priceCents } = item;
  const lines = linesOfItem(draft, id);
  const last = lines.at(-1);
  const more = item.sizes.length > 0 && last?.size && sizesLeft(draft, item).length > 0 && canAdd(draft, items, item, 0);
  return (
    <li>
      {(lines.length > 0 ? lines : [undefined]).map((line, n) => {
        const quantity = line?.quantity ?? 0;
        const isFull = !canAdd(draft, items, item, quantity);
        const label = t(n === 0 ? "order.howMany" : "order.howManyAnother", { name });
        const add = () => !isFull && onChange(line ? counted(draft, line.at, quantity + 1) : added(draft, id));
        return (
          <div key={n} className={a.block}>
            <div className={o.item}>
              {n === 0 && <div className={o.name}><b>{name}</b><span className={o.soft}>{price(locale, priceCents)}</span></div>}
              <div className={o.count} role="group" aria-label={label}>
                {line && (
                  <>
                    <button type="button" aria-label={t("order.removeOne", { name })} onClick={() => onChange(counted(draft, line.at, quantity - 1))}><Icon name="minus" /></button>
                    <output>{quantity}</output>
                  </>
                )}
                <button type="button" aria-label={t("order.addOne", { name })} aria-disabled={isFull} onClick={add}><Icon name="plus" /></button>
              </div>
            </div>
            {line && item.sizes.length > 0 && (
              <OptionGroup
                className={o.sizes}
                label={t("order.size", { name })}
                options={sizesLeft(draft, item, line.at).map((size) => ({ value: size, label: size }))}
                value={line.size}
                onChange={(size) => onChange(sized(draft, line.at, size))}
              />
            )}
          </div>
        );
      })}
      {more && <button type="button" className={a.link} aria-label={t("order.anotherSizeOf", { name })} onClick={() => onChange(added(draft, id))}>{t("order.anotherSize")}</button>}
    </li>
  );
}

/** 51 · It is ordered: what comes now, and whoever is left. */
function Done({ form, member: m, as }: { form: OrderForm; member: Required<OrderMember>; as: "placed" | "changed" }) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const other = as === "placed" ? form.members.find((x) => !x.order)?.member : undefined;
  return (
    <SentPage
      who={whose(t, m)}
      title={t(as === "placed" ? "order.done" : "order.changed")}
      help={orderedText(t, locale, m.order)}
      points={[
        { icon: "euro", text: t("order.donePay", { date: dayOnly(locale, form.payBy) }) },
        { icon: "pencil", text: t("order.doneChange", { date: dayOnly(locale, form.orderBy) }) },
        { icon: "check", text: t("order.doneHand") },
      ]}
      button={t("signUp.payNow")}
      onButton={() => nav.land(paymentPlace(m.order.paymentId))}
      second={other
        ? { label: other.isMe ? t("order.alsoMe") : t("order.alsoFor", { name: other.name }), onPress: () => nav.land(orderingPlace(form.id, other.id)) }
        : { label: t("order.see"), onPress: () => nav.land(formPlace(form.id)) }}
    />
  );
}

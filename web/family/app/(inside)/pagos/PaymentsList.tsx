"use client";

import { useEffect, useRef, useState } from "react";
import { Top } from "@/components/inside/activities/pieces";
import { useInside } from "@/components/inside/InsideProvider";
import { PaymentRow } from "@/components/inside/payments/PaymentRow";
import { PersonSelector } from "@/components/inside/PersonSelector";
import { Section, Title } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Icon } from "@/components/ui";
import { price } from "@/lib/activities/describe";
import { numberOf } from "@/lib/activities/days";
import { OrdersToPlace, useOrderForms } from "@/components/inside/orders/OrdersToPlace";
import { paymentsApi } from "@/lib/payments/client";
import { byDueDate, isEmpty, onePerTransfer, owedNow, paidDetail, reviewDetail, shortMonth, sumOf, toPayDetail, toPayState } from "@/lib/payments/describe";
import type { PaymentRound, PaymentsOverview } from "@/lib/payments/types";
import { everybody, type Whose } from "@/lib/whose";
import a from "@/components/inside/activities/activities.module.css";
import p from "@/components/inside/payments/payments.module.css";
import u from "@/components/inside/inside.module.css";

const NONE: PaymentsOverview = { toPayCents: 0, toPay: [], inReview: [], history: [] };

/** 39 · What the family has to pay, what is being checked and what is paid. */
export function PaymentsList() {
  const t = useT();
  const { group } = useInside();
  const [person, setPerson] = useState<string>();
  const people = useLoaded("people", async () => (group ? everybody() : []));
  const payers = people.data?.filter((x) => x.myRights.includes("pay")) ?? [];
  const chosen = payers.find((x) => x.id === person);
  const loaded = useLoaded(person ?? "all", async () => ({ person, overview: group ? await paymentsApi.overview(person) : NONE }), { watch: true });
  const forms = useOrderForms();
  // What there is belongs to another person: it is not shown under the wrong name.
  const overview = loaded.data && loaded.data.person === person ? loaded.data.overview : undefined;
  const failed = loaded.error !== undefined && !loaded.loading;
  const nothing = Boolean(overview && isEmpty(overview));
  return (
    <main className={u.page} aria-busy={loaded.loading}>
      <Top href="/inicio" label="calendar.backHome" back name={t("calendar.home")}>
        <Title as="h1" size={44}>{t("payments.title")}</Title>
        {payers.length > 1 && (!nothing || person) && <PersonSelector people={payers} person={person} onPerson={setPerson} />}
        {overview && !nothing && <Total overview={overview} />}
      </Top>
      {overview ? (
        <div className={[u.margin, a.body].join(" ")}>
          {failed && <Staleness at={loaded.at} error={loaded.error} />}
          {nothing ? <Nothing person={chosen} /> : <Lists key={person} overview={overview} />}
          <OrdersToPlace of={forms} person={person} />
        </div>
      ) : failed ? <LoadFailed error={loaded.error} retry={loaded.reload} /> : <Loading untitled />}
    </main>
  );
}

function Total({ overview }: { overview: PaymentsOverview }) {
  const t = useT();
  const locale = useLocale();
  const now = owedNow(overview.toPay);
  const count = now.length;
  return (
    <div className={p.total} role="status">
      <p className={[u.title, p.figure].join(" ")}>{price(locale, sumOf(now))}</p>
      <p className={a.strong}>{count === 0 ? t("payments.upToDate") : count === 1 ? t("payments.countOne") : t("payments.countMany", { count })}</p>
    </div>
  );
}

function Nothing({ person }: { person?: Whose }) {
  const t = useT();
  return (
    <div className={p.heading}>
      <Title as="h2" size={34}>{!person ? t("payments.nothing") : person.isMe ? t("payments.nothingMe") : t("payments.nothingOne", { name: person.name })}</Title>
      <p className={u.help17}>{t("payments.nothingHelp")}</p>
    </div>
  );
}

function Lists({ overview: { inReview, history, ...overview } }: { overview: PaymentsOverview }) {
  const t = useT();
  const locale = useLocale();
  const toPay = owedNow(overview.toPay);
  return (
    <>
      {toPay.length > 0 && (
        <Section title={t("payments.toPay")}>
          {toPay.length > 1 && <p className={u.help17}>{t("payments.oneEach")}</p>}
          <ul className={a.days}>
            {byDueDate(toPay).map(({ day, payments }) => (
              <li key={day} className={a.day}>
                <p className={a.date}>
                  <Title as="span" size={34}>{numberOf(day)}</Title>
                  <span className={a.weekday}>{shortMonth(locale, day)}</span>
                </p>
                <ul className={a.ofDay}>
                  {payments.map((x) => {
                    const { tone, text } = toPayState(x);
                    return (
                      <PaymentRow key={x.id} payment={x} tone={tone}>
                        <span className={a.detail}>{toPayDetail(t, x)}</span>
                        {text && <span className={a.state}><Icon name="attention" size={18} /><span>{t(text)}</span></span>}
                      </PaymentRow>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {inReview.length > 0 && (
        <Section title={t("payments.inReview")} className={p.closer}>
          <ul className={p.plain}>
            {onePerTransfer(inReview).map((x) => (
              <PaymentRow key={x.id} payment={x}><span className={a.soft}><Icon name="clock" size={18} /><span>{reviewDetail(t, locale, x)}</span></span></PaymentRow>
            ))}
          </ul>
        </Section>
      )}
      <Paid rounds={history.filter((r) => r.payments.length > 0)} />
    </>
  );
}

/** The last round, and the ones before when they are asked for, one at a time. */
function Paid({ rounds }: { rounds: readonly PaymentRound[] }) {
  const t = useT();
  const locale = useLocale();
  const [shown, setShown] = useState(1);
  const last = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (shown > 1) last.current?.focus();
  }, [shown]);
  if (rounds.length === 0) return null;
  const next = rounds[shown];
  return (
    <Section title={t("payments.paid")} className={p.closer}>
      {rounds.slice(0, shown).map((round, i) => (
        <div key={round.id}>
          <h3 ref={i === shown - 1 ? last : undefined} tabIndex={-1} className={p.roundName}>{t("payments.round", { name: round.name })}</h3>
          <ul className={p.plain}>
            {onePerTransfer(round.payments).map((x) => (
              <PaymentRow key={x.id} payment={x}><span className={a.soft}><Icon name="check" size={18} /><span>{paidDetail(t, locale, x)}</span></span></PaymentRow>
            ))}
          </ul>
        </div>
      ))}
      {next && <button type="button" className={[a.link, p.start].join(" ")} onClick={() => setShown(shown + 1)}>{t("payments.seeRound", { name: next.name })}</button>}
    </Section>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { OptionGroup } from "@/components/controls";
import { Facts, Top } from "@/components/inside/activities/pieces";
import { OpenFileNotices } from "@/components/inside/OpenFileNotices";
import { Row, RowButton, Title } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Button, ButtonLink, Icon, Notice, type IconName } from "@/components/ui";
import { price } from "@/lib/activities/describe";
import { dayMonthYear } from "@/lib/dates";
import { useOpenFile } from "@/lib/documents/useOpenFile";
import { errorMessage } from "@/lib/errors";
import { formPlace } from "@/lib/orders/places";
import { paymentsApi } from "@/lib/payments/client";
import { amountOf, breakdown, breakdownOfAll, dayOnly, fullDay, goesInTransfer, rejectedProof, sentProof, waysToPay } from "@/lib/payments/describe";
import { choicePlace, PAYMENTS, proofPlace } from "@/lib/payments/places";
import type { PaymentAccount, PaymentDetail } from "@/lib/payments/types";
import { saveFile } from "@/lib/save-file";
import { Slip } from "./Slip";
import a from "@/components/inside/activities/activities.module.css";
import p from "@/components/inside/payments/payments.module.css";
import u from "@/components/inside/inside.module.css";

const TOP = { href: PAYMENTS, label: "payments.back", back: true } as const;

/** 40 · One payment: what is needed for the transfer or, once a proof was sent, how it goes. */
export function Payment({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  // In the address, not in the page: going back from the proof finds what was chosen.
  const wantsAll = useSearchParams().has("todo");
  const { data, error, loading, at, reload } = useLoaded(id, () => paymentsApi.view(id), { watch: true });
  if (!data) {
    return (
      <main className={u.page} aria-busy={loading}>
        <Top {...TOP} name={t("payments.title")}>{null}</Top>
        {error === undefined || loading ? <Loading like="card" /> : <LoadFailed error={error} retry={reload} messages={{ "not-found": "payment.gone", "missing-right": "payment.gone" }} />}
      </main>
    );
  }
  const { payment } = data;
  const toPay = payment.status === "pending" || payment.status === "rejected";
  const ways = toPay && data.canSend ? waysToPay(t, locale, data) : undefined;
  const all = Boolean(ways) && wantsAll;
  const choose = (next: boolean) => window.history.replaceState(null, "", choicePlace(id, next));
  return (
    <main className={u.page} aria-busy={loading}>
      <Top {...TOP} name={t("payments.title")}>
        <Heading detail={data} all={all} />
      </Top>
      <div className={[u.margin, a.body].join(" ")}>
        <Staleness at={at} error={error} />
        {toPay ? <ToPay detail={data} all={all} ways={ways && <Ways ways={ways} all={all} onChoose={choose} />} reload={reload} /> : payment.status === "in-review" ? <InReview detail={data} /> : <Paid detail={data} />}
        {payment.orderFormId && <Row href={formPlace(payment.orderFormId)} plain title={t("payment.seeOrder")} />}
      </div>
      {toPay && data.canSend && data.account && (
        <div className={a.foot}>
          <ButtonLink href={proofPlace(id, all)} arrow>{t(payment.status === "rejected" ? "payment.sendAnother" : "payment.done")}</ButtonLink>
        </div>
      )}
    </main>
  );
}

/** The next part, or all that is left. Paying more is never taken for granted. */
function Ways({ ways, all, onChoose }: { ways: NonNullable<ReturnType<typeof waysToPay>>; all: boolean; onChoose: (all: boolean) => void }) {
  const t = useT();
  const locale = useLocale();
  const label = ({ title, detail, cents }: (typeof ways)["next"]) => (
    <>
      <span className={p.dot} aria-hidden="true"><Icon name="check" size={18} /></span>
      <span className={a.text}><b>{title}</b>{detail}</span>
      <span className={p.amount}>{price(locale, cents)}</span>
    </>
  );
  return (
    <section className={u.section}>
      <Title as="h2" size={27} id="how-much">{t("payment.howMuch")}</Title>
      <OptionGroup
        labelledBy="how-much"
        className={p.choice}
        optionClassName={p.option}
        options={[{ value: "next", label: label(ways.next) }, { value: "all", label: label(ways.all) }]}
        value={all ? "all" : "next"}
        onChange={(way) => onChoose(way === "all")}
      />
    </section>
  );
}

function Heading({ detail, all }: { detail: PaymentDetail; all: boolean }) {
  const t = useT();
  const locale = useLocale();
  const { payment, remaining } = detail;
  const { status, dueDate, overdue, paidAt } = payment;
  const sign = (icon: IconName, text: string) => <p className={a.sign}><Icon name={icon} /><span>{text}</span></p>;
  return (
    <div className={p.heading}>
      <p className={a.semibold}>{goesInTransfer(t, detail, all)}</p>
      <Title as="h1" size={34}>{payment.title}</Title>
      <p className={[u.title, p.figure].join(" ")} aria-live={remaining && "polite"}>{price(locale, all && remaining ? remaining.amountCents : amountOf(payment))}</p>
      {status === "in-review" ? sign("clock", t("payments.inReview"))
        : status === "paid" ? sign("check", paidAt ? t("payment.paidOn", { date: dayOnly(locale, paidAt) }) : t("payments.paid"))
        : overdue ? sign("attention", t("payment.wasUntil", { date: dayOnly(locale, dueDate) }))
        : <p className={a.strong}>{t("payment.until", { date: fullDay(locale, dueDate) })}</p>}
    </div>
  );
}

function ToPay({ detail, all, ways, reload }: { detail: PaymentDetail; all: boolean; ways: ReactNode; reload: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { account, payment } = detail;
  const again = payment.status === "rejected";
  const message = rejectedProof(detail)?.familyMessage;
  return (
    <>
      {payment.overdue && !again && account && <p>{t("payment.overdueHelp")}</p>}
      {again && (
        <Highlighted title={t("payments.anotherProof")}>
          {message && <p className={a.said}>{t("payment.message", { message })}</p>}
          <p className={p.small}>{t("payment.doNotRepeat")}</p>
        </Highlighted>
      )}
      {account ? (
        <>
          {account.changed && <AccountChanged account={account} onChecked={reload} />}
          {ways}
          <Slip status={payment.status} account={account} amountCents={all ? detail.remaining!.amountCents : payment.amountCents} reference={all ? detail.remaining!.reference : detail.reference} />
          {!again && (
            <>
              <Breakdown lines={all ? breakdownOfAll(t, locale, detail.remaining!) : breakdown(t, locale, detail)} />
              <Facts facts={[{ icon: "document", text: t("payment.thenProof") }, { icon: "again", text: t("payment.comeBack") }]} />
            </>
          )}
        </>
      ) : (
        <div className={p.heading}>
          <Title as="h2" size={27}>{t("payment.noAccount")}</Title>
          <p>{t("payment.noAccountHelp")}</p>
        </div>
      )}
    </>
  );
}

function Highlighted({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={[a.card, a.lila].join(" ")}>
      <div className={a.fact}><Icon name="attention" /><Title as="h2" size={27}>{title}</Title></div>
      {children}
    </section>
  );
}

/** Somebody could have written pretending to be the group: it is checked with somebody, not with a message. */
function AccountChanged({ account, onChecked }: { account: PaymentAccount; onChecked: () => void }) {
  const t = useT();
  const locale = useLocale();
  const busy = useRef(false);
  const [saying, setSaying] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const checked = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaying(true);
    setError(undefined);
    try {
      await paymentsApi.acknowledgeAccount(account.id);
      onChecked();
    } catch (e) {
      setError(errorMessage(e));
      setSaying(false);
    }
    busy.current = false;
  };
  return (
    <Highlighted title={t("payment.accountChanged")}>
      <p>{t("payment.accountChangedHelp", { date: dayOnly(locale, account.since) })}</p>
      {error && <Notice>{t(error)}</Notice>}
      <Button kind="white" trailing="check" aria-busy={saying} onClick={() => void checked()}>{t(saying ? "common.busy" : "payment.accountChecked")}</Button>
    </Highlighted>
  );
}

function Breakdown({ lines }: { lines: readonly [string, string][] }) {
  const t = useT();
  return (
    <section className={p.breakdownBlock}>
      <Title as="h2" size={27}>{t("payment.from")}</Title>
      <dl className={p.breakdown}>
        {lines.map(([what, amount]) => <div key={what}><dt>{what}</dt><dd>{amount}</dd></div>)}
      </dl>
    </section>
  );
}

function InReview({ detail }: { detail: PaymentDetail }) {
  const t = useT();
  const locale = useLocale();
  const { open, opening, ...result } = useOpenFile((proofId) => paymentsApi.proofLink(detail.payment.id, proofId));
  const proof = sentProof(detail);
  if (!proof) return <Facts facts={[{ icon: "clock", text: t("payment.willCheckBoth") }]} />;
  const date = fullDay(locale, proof.sentAt);
  const { together } = detail.payment;
  const said = { date, count: together?.payments ?? 1 };
  const check = (both: boolean) => together ? t("payment.oneReceipt", { amount: price(locale, together.amountCents) }) : t(both ? "payment.willCheckBoth" : "payment.willCheck");
  if (!proof.sentByMe) {
    return (
      <Facts
        facts={[
          { icon: "document", text: t(together ? "payment.sentByOtherParts" : "payment.sentByOther", said) },
          { icon: "lock", text: t("payment.onlyWhoSent") },
          { icon: "clock", text: check(true) },
        ]}
      />
    );
  }
  return (
    <>
      <Facts facts={[{ icon: "document", text: t(together ? "payment.sentByMeParts" : "payment.sentByMe", said) }, { icon: "clock", text: check(false) }]} />
      <div>
        <button type="button" className={a.link} aria-busy={opening === proof.id} onClick={() => void open(proof.id)}>
          <Icon name="document" size={20} /><span>{t(opening ? "common.busy" : "payment.seeProof")}</span>
        </button>
        <OpenFileNotices {...result} />
      </div>
    </>
  );
}

function Paid({ detail }: { detail: PaymentDetail }) {
  const t = useT();
  const locale = useLocale();
  return (
    <>
      {detail.receipt && <Receipt id={detail.payment.id} receipt={detail.receipt} />}
      {/* The parts of one transfer are named above, and its receipt has them all. */}
      {!detail.payment.together && <Breakdown lines={breakdown(t, locale, detail)} />}
    </>
  );
}

/** The PDF goes from the server to where the person keeps it: the app does not. */
function Receipt({ id, receipt: { number, issuedAt } }: { id: string; receipt: NonNullable<PaymentDetail["receipt"]> }) {
  const t = useT();
  const locale = useLocale();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      saveFile(await paymentsApi.receipt(id), `${t("payment.receipt", { number })}.pdf`);
    } catch (e) {
      setError(errorMessage(e));
    }
    setSaving(false);
    busy.current = false;
  };
  return (
    <div className={p.heading}>
      <RowButton
        plain={false}
        busy={saving}
        trailing="download"
        lead={<span aria-hidden="true" className={u.initial}><Icon name="document" size={24} /></span>}
        title={t("payment.receipt", { number })}
        detail={saving ? t("common.busy") : t("payment.receiptDetail", { date: dayMonthYear(locale, issuedAt) })}
        onClick={() => void save()}
      />
      {error && <Notice>{t(error)}</Notice>}
    </div>
  );
}

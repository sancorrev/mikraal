"use client";

import { useRef, useState, type ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Facts, Top } from "@/components/inside/activities/pieces";
import { OpenFileNotices } from "@/components/inside/OpenFileNotices";
import { RowButton, Title } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Button, ButtonLink, Icon, Notice, type IconName } from "@/components/ui";
import { price } from "@/lib/activities/describe";
import { dayMonthYear } from "@/lib/dates";
import { useOpenFile } from "@/lib/documents/useOpenFile";
import { errorMessage } from "@/lib/errors";
import { paymentsApi } from "@/lib/payments/client";
import { breakdown, dayOnly, fullDay, rejectedProof, sentProof, whose } from "@/lib/payments/describe";
import { PAYMENTS, proofPlace } from "@/lib/payments/places";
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
  return (
    <main className={u.page} aria-busy={loading}>
      <Top {...TOP} name={t("payments.title")}>
        <Heading detail={data} />
      </Top>
      <div className={[u.margin, a.body].join(" ")}>
        <Staleness at={at} error={error} />
        {toPay ? <ToPay detail={data} reload={reload} /> : payment.status === "in-review" ? <InReview detail={data} /> : <Paid detail={data} />}
      </div>
      {toPay && data.canSend && data.account && (
        <div className={a.foot}>
          <ButtonLink href={proofPlace(id)} arrow>{t(payment.status === "rejected" ? "payment.sendAnother" : "payment.done")}</ButtonLink>
        </div>
      )}
    </main>
  );
}

function Heading({ detail: { payment } }: { detail: PaymentDetail }) {
  const t = useT();
  const locale = useLocale();
  const { status, dueDate, overdue, paidAt } = payment;
  const sign = (icon: IconName, text: string) => <p className={a.sign}><Icon name={icon} /><span>{text}</span></p>;
  return (
    <div className={p.heading}>
      <p className={a.semibold}>{whose(t, payment)}</p>
      <Title as="h1" size={34}>{payment.title}</Title>
      <p className={[u.title, p.figure].join(" ")}>{price(locale, payment.amountCents)}</p>
      {status === "in-review" ? sign("clock", t("payments.inReview"))
        : status === "paid" ? sign("check", paidAt ? t("payment.paidOn", { date: dayOnly(locale, paidAt) }) : t("payments.paid"))
        : overdue ? sign("attention", t("payment.wasUntil", { date: dayOnly(locale, dueDate) }))
        : <p className={a.strong}>{t("payment.until", { date: fullDay(locale, dueDate) })}</p>}
    </div>
  );
}

function ToPay({ detail, reload }: { detail: PaymentDetail; reload: () => void }) {
  const t = useT();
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
          <Slip detail={detail} account={account} />
          {!again && (
            <>
              <Breakdown detail={detail} />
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

function Breakdown({ detail }: { detail: PaymentDetail }) {
  const t = useT();
  const locale = useLocale();
  return (
    <section className={p.breakdownBlock}>
      <Title as="h2" size={27}>{t("payment.from")}</Title>
      <dl className={p.breakdown}>
        {breakdown(t, locale, detail).map(([what, amount]) => <div key={what}><dt>{what}</dt><dd>{amount}</dd></div>)}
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
  if (!proof.sentByMe) {
    return (
      <Facts
        facts={[
          { icon: "document", text: t("payment.sentByOther", { date }) },
          { icon: "lock", text: t("payment.onlyWhoSent") },
          { icon: "clock", text: t("payment.willCheckBoth") },
        ]}
      />
    );
  }
  return (
    <>
      <Facts facts={[{ icon: "document", text: t("payment.sentByMe", { date }) }, { icon: "clock", text: t("payment.willCheck") }]} />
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
  return (
    <>
      {detail.receipt && <Receipt id={detail.payment.id} receipt={detail.receipt} />}
      <Breakdown detail={detail} />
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

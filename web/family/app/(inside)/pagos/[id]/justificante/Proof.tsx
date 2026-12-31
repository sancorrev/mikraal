"use client";

import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Facts } from "@/components/inside/activities/pieces";
import { CloseLink } from "@/components/inside/CloseLink";
import { Title } from "@/components/inside/pieces";
import { SentPage } from "@/components/inside/SentPage";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Icon, Notice, SquareButton } from "@/components/ui";
import { price } from "@/lib/activities/describe";
import { ACCEPTED, preparePage } from "@/lib/documents/prepare";
import { putFile } from "@/lib/documents/store";
import { ApiError } from "@/lib/http";
import { paymentsApi } from "@/lib/payments/client";
import { goesInTransfer, nextToPay } from "@/lib/payments/describe";
import { choicePlace, paymentPlace, PAYMENTS } from "@/lib/payments/places";
import { sendProof, type ChosenProof } from "@/lib/payments/send";
import type { FamilyPayment, PaymentDetail } from "@/lib/payments/types";
import { useStepNav } from "@/lib/step-nav";
import { uuidv7 } from "@/lib/uuid";
import a from "@/components/inside/activities/activities.module.css";
import p from "@/components/inside/payments/payments.module.css";
import u from "@/components/inside/inside.module.css";

/** 41 and 42 · The proof of the transfer: one file, that is sent and leaves nothing here. */
export function Proof({ id, all }: { id: string; all: boolean }) {
  const t = useT();
  const { data, error, loading, reload } = useLoaded(id, () => paymentsApi.view(id));
  const [sent, setSent] = useState<{ next?: FamilyPayment }>();
  const [leftChanged, setLeftChanged] = useState(false);
  // All that is left was chosen, and there is no longer more than this one: it is not decided for the family.
  const changed = leftChanged || Boolean(data?.canSend && all && !data.remaining);
  if (data && sent) return <Sent detail={data} all={all} next={sent.next} />;
  if (data?.canSend && !changed) return <Choosing detail={data} all={all} onSent={setSent} onChanged={(code) => (code === LEFT_CHANGED ? setLeftChanged(true) : reload())} />;
  return (
    <main className={u.page} aria-busy={loading}>
      <div className={a.form}>
        <CloseLink href={paymentPlace(id)} />
        {data && (
          <>
            <div className={p.heading}>
              <Title as="h1" size={44}>{t(changed ? "proof.leftChanged" : "proof.notNeeded")}</Title>
              <p>{t(changed ? "proof.leftChangedHelp" : data.payment.status === "in-review" ? "proof.notNeededHelp" : data.account || data.payment.status === "paid" ? "proof.notNeededNow" : "payment.noAccountHelp")}</p>
            </div>
            <SeePayment id={id} />
          </>
        )}
      </div>
      {!data && (error === undefined || loading ? <Loading like="card" /> : <LoadFailed error={error} retry={reload} messages={{ "not-found": "payment.gone", "missing-right": "payment.gone" }} />)}
    </main>
  );
}

function SeePayment({ id }: { id: string }) {
  const t = useT();
  const nav = useStepNav();
  return <Button center onClick={() => nav.land(paymentPlace(id))}>{t("proof.seePayment")}</Button>;
}

interface Chosen extends ChosenProof {
  /** Only to recognise it here: it is not sent. */
  name: string;
  preview?: string;
}

const LEFT_CHANGED = "payments-left-changed";
/** What each refusal of a file means here. */
const PROBLEMS: Partial<Record<string, MessageKey>> = { "file-type-not-allowed": "deliver.badType", "file-too-large": "proof.tooLarge", "file-empty": "deliver.empty" };
/** Somebody else sent it, it was paid, or it is not asked for any more: it is read again. */
const CHANGED = [LEFT_CHANGED, "payment-not-open", "group-account-missing", "not-found", "missing-right"];
const othersOf = ({ payment, remaining }: PaymentDetail) => remaining?.payments.map((p) => p.id).filter((id) => id !== payment.id) ?? [];
const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : "server");

function Choosing({ detail, all, onSent, onChanged }: { detail: PaymentDetail; all: boolean; onSent: (sent: { next?: FamilyPayment }) => void; onChanged: (code: string) => void }) {
  const t = useT();
  const online = useOnline();
  const { payment } = detail;
  const [chosen, setChosen] = useState<Chosen>();
  const [preparing, setPreparing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const [failed, setFailed] = useState(false);
  const controller = useRef<AbortController>(undefined);
  const shown = useRef<string>(undefined);

  // Leaving halfway cancels the upload and lets go of the preview.
  useEffect(() => () => {
    controller.current?.abort();
    if (shown.current) URL.revokeObjectURL(shown.current);
  }, []);

  const put = (next: Chosen | undefined) => {
    if (shown.current && shown.current !== next?.preview) URL.revokeObjectURL(shown.current);
    shown.current = next?.preview;
    setChosen(next);
  };
  const choose = async (file: File | undefined, photo: boolean) => {
    if (!file) return;
    setError(undefined);
    setFailed(false);
    setPreparing(true);
    try {
      const { blob, mimeType } = await preparePage(file);
      put({
        id: uuidv7(), blob, mimeType, uploaded: false, name: photo ? t("proof.photoName") : file.name,
        preview: mimeType === "application/pdf" ? undefined : URL.createObjectURL(blob),
      });
    } catch (e) {
      setError(PROBLEMS[codeOf(e)] ?? "deliver.badType");
    }
    setPreparing(false);
  };
  const send = async () => {
    if (!chosen || controller.current) return;
    const mine = (controller.current = new AbortController());
    setSending(true);
    setError(undefined);
    try {
      await sendProof(payment.id, chosen, { api: paymentsApi, put: putFile }, (now) => setChosen((c) => c && { ...c, ...now }), mine.signal, all ? othersOf(detail) : []);
      // The next one is only offered: the proof is already with the treasury.
      const next = await paymentsApi.overview().then((o) => nextToPay(o, payment), () => undefined);
      put(undefined);
      return onSent({ next });
    } catch (e) {
      controller.current = undefined;
      if (mine.signal.aborted) return;
      const code = codeOf(e);
      if (CHANGED.includes(code)) return onChanged(code);
      if (PROBLEMS[code]) put(undefined);
      setFailed(!PROBLEMS[code]);
      setError(PROBLEMS[code] ?? (code === "offline" ? "proof.notSent" : "proof.notSentServer"));
      setSending(false);
    }
  };

  const action = !chosen
    ? <Button kind="disabled">{t(preparing ? "deliver.preparing" : "proof.missing")}</Button>
    : <Button kind={online ? "primary" : "disabled"} arrow aria-busy={sending} onClick={() => void send()}>{t(sending ? "proof.sending" : failed ? "proof.sendAgain" : "proof.send")}</Button>;
  return (
    <Screen
      offlineMessage="proof.offline"
      header={
        <>
          <CloseLink href={choicePlace(payment.id, all)} />
          <p className={a.backName}>{goesInTransfer(t, detail, all)}</p>
        </>
      }
      actions={action}
    >
      <div className={p.heading}>
        <Title as="h1" size={44}>{t("proof.title")}</Title>
        <p className={u.help17}>{t("proof.help")}</p>
      </div>
      {chosen ? <File chosen={chosen} onRemove={sending ? undefined : () => { put(undefined); setError(undefined); setFailed(false); }} /> : <Ways onFile={(file, photo) => void choose(file, photo)} />}
      {error && <Notice>{t(error)}</Notice>}
      <div className={a.plainText}><Facts facts={[{ icon: "lock", text: t("proof.private") }]} /></div>
    </Screen>
  );
}

function Ways({ onFile }: { onFile: (file: File | undefined, photo: boolean) => void }) {
  const t = useT();
  const files = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const picked = (input: HTMLInputElement, photo: boolean) => {
    onFile(input.files?.[0], photo);
    // So the same file can be chosen again, and the browser lets go of it.
    input.value = "";
  };
  const way = (icon: "document" | "camera", title: MessageKey, help: MessageKey, onClick: () => void) => (
    <button type="button" className={p.way} onClick={onClick}>
      <Icon name={icon} size={28} />
      <span><Title as="span" size={27}>{t(title)}</Title><small>{t(help)}</small></span>
    </button>
  );
  return (
    <div className={p.ways}>
      <input ref={files} hidden type="file" accept={ACCEPTED} data-testid="files" onChange={(e) => picked(e.currentTarget, false)} />
      <input ref={camera} hidden type="file" accept="image/*" capture="environment" data-testid="camera" onChange={(e) => picked(e.currentTarget, true)} />
      {way("document", "proof.file", "proof.fileHelp", () => files.current?.click())}
      {way("camera", "proof.photo", "proof.photoHelp", () => camera.current?.click())}
    </div>
  );
}

function File({ chosen, onRemove }: { chosen: Chosen; onRemove?: () => void }) {
  const t = useT();
  return (
    <figure className={p.chosen}>
      <div className={p.paper}>
        {/* A preview in memory: next/image would send it to the server. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {chosen.preview ? <img src={chosen.preview} alt="" /> : <Icon name="document" size={48} />}
      </div>
      {onRemove && <span className={p.remove}><SquareButton small icon="close" label={t("proof.remove")} onClick={onRemove} /></span>}
      <figcaption>{chosen.name}</figcaption>
    </figure>
  );
}

/** 42 · It has reached the treasury, and the next one that waits for a transfer. */
function Sent({ detail, all, next }: { detail: PaymentDetail; all: boolean; next?: FamilyPayment }) {
  const { payment, remaining } = detail;
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const toPayments = { label: t("proof.seePayments"), onPress: () => nav.land(PAYMENTS) };
  const first = next && {
    label: t(next.member.isMe ? "proof.payNextMe" : "proof.payNext", { name: next.member.name, amount: price(locale, next.amountCents) }),
    onPress: () => nav.land(paymentPlace(next.id)),
  };
  return (
    <SentPage
      who={goesInTransfer(t, detail, all)}
      title={t("proof.sent")}
      long
      help={t("proof.sentWhat", { title: payment.title, amount: price(locale, all && remaining ? remaining.amountCents : payment.amountCents) })}
      points={[{ icon: "clock", text: t("proof.willCheck") }, { icon: "bell", text: t(all ? "proof.willTellOne" : "proof.willTell") }]}
      button={(first ?? toPayments).label}
      onButton={(first ?? toPayments).onPress}
      second={first && toPayments}
    />
  );
}

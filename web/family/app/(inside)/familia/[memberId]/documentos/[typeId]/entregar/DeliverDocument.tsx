"use client";

import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { DayField } from "@/components/inside/DayField";
import { useInside } from "@/components/inside/InsideProvider";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useOpener } from "@/components/inside/useOpener";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Notice } from "@/components/ui";
import { deliveriesApi, documentsApi } from "@/lib/documents/client";
import { deliver } from "@/lib/documents/deliver";
import { reviewerKey } from "@/lib/documents/describe";
import { putFile } from "@/lib/documents/store";
import type { FamilyDocumentDetail } from "@/lib/documents/types";
import { usePages } from "@/lib/documents/usePages";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { afterSending } from "@/lib/notifications/after-sending";
import { useStepNav } from "@/lib/step-nav";
import { uuidv7 } from "@/lib/uuid";
import { whoseOf, type Whose } from "@/lib/whose";
import { AddPages, PageGrid } from "./PageGrid";
import u from "@/components/inside/inside.module.css";
import f from "../../../../family.module.css";

/** 18 · Entregar un documento, on its own: without the bar, with the cross. */
export function DeliverDocument({ memberId, typeId }: { memberId: string; typeId: string }) {
  const t = useT();
  const documents = `/familia/${memberId}/documentos`;
  const { data, error, loading, reload } = useLoaded(`${memberId}/${typeId}`, async () => {
    const [whose, detail] = await Promise.all([whoseOf(memberId), documentsApi.detail(memberId, typeId)]);
    return { whose, detail };
  });
  if (data?.whose.myRights.includes("documents")) return <Delivery {...data} back={`${documents}/${typeId}`} />;
  return (
    <main className={u.page}>
      <div className={[u.margin, f.page].join(" ")}>
        <CloseLink href={documents} />
        {data && (
          <>
            <Title as="h1" size={44}>{data.detail.document.type.name}</Title>
            <p>{t("documents.notAllowed", { name: data.whose.name })}</p>
          </>
        )}
      </div>
      {!data && (error === undefined || loading ? <Loading /> : <LoadFailed error={error} retry={reload} messages={{ "not-found": "document.notFound" }} />)}
    </main>
  );
}

/** What each refusal means here. */
const PROBLEMS: Partial<Record<string, MessageKey>> = {
  "file-type-not-allowed": "deliver.badType",
  "file-too-large": "deliver.tooLarge",
  "file-empty": "deliver.empty",
  "too-many-pages": "deliver.tooMany",
  "document-type-archived": "deliver.archived",
};
const DATE_PROBLEMS: Partial<Record<string, MessageKey>> = {
  "document-already-expired": "deliver.badDate",
  "expiry-date-required": "deliver.needsDate",
};
const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : "server");

/** «Cancelar» takes the place of «Enviar»: the second press of a double one is not a cancellation. */
const DOUBLE_PRESS_MS = 700;

type Stage = "choosing" | "sending" | "failed";

function Delivery({ whose, detail, back }: { whose: Whose; detail: FamilyDocumentDetail; back: string }) {
  const t = useT();
  const nav = useStepNav();
  const { account } = useInside();
  const opener = useOpener();
  const online = useOnline();
  const { type } = detail.document;
  const needsDate = type.validity === "expiry-date";
  const { pages, add, remove, change, clear } = usePages();
  const [expiresOn, setExpiresOn] = useState("");
  const [stage, setStage] = useState<Stage>("choosing");
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const [dateError, setDateError] = useState<MessageKey>();
  const [failure, setFailure] = useState<unknown>();
  const sending = useRef<AbortController>(undefined);
  const startedAt = useRef(0);
  /** One id for what is being sent: it changes only if what is sent changes. */
  const requestId = useRef(uuidv7());
  const title = useRef<HTMLElement>(null);

  // Leaving halfway cancels the upload; the pages are released by usePages.
  useEffect(() => () => sending.current?.abort(), []);
  // Each stage is another screen: its title is read out and the keyboard starts there.
  useEffect(() => {
    if (stage !== "choosing") title.current?.focus();
  }, [stage]);

  const choose = async (files: File[]) => {
    if (files.length === 0) return;
    setError(undefined);
    setPreparing(true);
    requestId.current = uuidv7();
    try {
      await add(files);
    } catch (e) {
      setError(PROBLEMS[codeOf(e)] ?? errorMessage(e));
    }
    setPreparing(false);
  };

  const send = async () => {
    if (sending.current || pages.length === 0 || (needsDate && !expiresOn)) return;
    const controller = (sending.current = new AbortController());
    startedAt.current = performance.now();
    setError(undefined);
    setDateError(undefined);
    setStage("sending");
    try {
      await deliver(
        { requestId: requestId.current, memberId: whose.id, typeId: type.id, expiresOn: needsDate ? expiresOn : undefined },
        pages,
        { api: deliveriesApi, put: putFile },
        change,
        controller.signal,
      );
      clear();
      opener?.sent("documents", [{ memberId: whose.id, requestId: requestId.current }]);
      if (opener) nav.land(opener.href);
      else await afterSending(account.id, back, nav.land);
    } catch (e) {
      sending.current = undefined;
      if (controller.signal.aborted) return setStage("choosing");
      const code = codeOf(e);
      if (DATE_PROBLEMS[code] || PROBLEMS[code]) {
        // Something to correct: back to the pages, saying what.
        setDateError(DATE_PROBLEMS[code]);
        setError(PROBLEMS[code]);
        return setStage("choosing");
      }
      setFailure(e);
      setStage("failed");
    }
  };

  const cancel = () => {
    if (performance.now() - startedAt.current > DOUBLE_PRESS_MS) sending.current?.abort();
  };

  if (stage === "sending") {
    return (
      <Screen
        offlineMessage="errors.offline"
        actions={<Button kind="quiet" onClick={cancel}>{t("deliver.cancel")}</Button>}
      >
        <p className={[f.topName, f.topLine].join(" ")}>{`${type.name} · ${whose.name}`}</p>
        <div className={f.intro}>
          <Title as="h1" size={44} ref={title} focusable>{t("deliver.uploading")}</Title>
          <p className={u.help17}>{t("deliver.uploadingHelp")}</p>
        </div>
        <PageGrid pages={pages} progress />
      </Screen>
    );
  }
  if (stage === "failed") {
    const missing = pages.filter((p) => p.state !== "uploaded").length;
    const offline = codeOf(failure) === "offline";
    const heading = missing === 0 ? t("deliver.failedSend") : missing === 1 ? t("deliver.failedOne") : t("deliver.failedMany", { count: missing });
    // Without an answer to the last step, nobody knows whether the group has it: it is not said that it does not.
    const help: MessageKey = missing === 0 ? "deliver.failedSendHelp" : offline ? "deliver.failedHelp" : "deliver.failedServerHelp";
    return (
      <Screen
        offlineMessage="errors.offline"
        header={<CloseLink href={back} />}
        actions={
          <>
            <Button arrow onClick={() => void send()}>{t("deliver.tryAgain")}</Button>
            <Button kind="quiet" onClick={() => setStage("choosing")}>{t("deliver.change")}</Button>
          </>
        }
      >
        <div className={f.intro}>
          <Title as="h1" size={44} ref={title} focusable>{heading}</Title>
          <p className={u.help17}>{t(help)}</p>
        </div>
        <PageGrid pages={pages} progress />
      </Screen>
    );
  }

  const section = whose.section?.name;
  const missing: MessageKey | undefined = pages.length === 0 ? "deliver.noPages" : needsDate && !expiresOn ? "deliver.noDate" : undefined;
  return (
    <Screen
      offlineMessage="deliver.offline"
      header={
        <>
          <CloseLink href={back} />
          <p className={f.topName}>{whose.name}</p>
        </>
      }
      actions={
        missing || !online ? (
          <Button kind="disabled">{t(missing ?? "deliver.send")}</Button>
        ) : (
          <Button arrow onClick={() => void send()}>{t("deliver.send")}</Button>
        )
      }
    >
      <div className={f.intro}>
        <Title as="h1" size={44}>{type.name}</Title>
        {type.explanation && <p className={u.help17}>{type.explanation}</p>}
      </div>
      <div className={f.pagesBlock}>
        <PageGrid
          pages={pages}
          onRemove={(key) => {
            requestId.current = uuidv7();
            remove(key);
          }}
        />
        <AddPages first={pages.length === 0} preparing={preparing} onFiles={(files) => void choose(files)} />
        {error && <Notice>{t(error)}</Notice>}
      </div>
      {needsDate && (
        <DayField
          label={t("deliver.expiry")}
          value={expiresOn}
          error={dateError && t(dateError)}
          onChange={(value) => {
            requestId.current = uuidv7();
            setDateError(undefined);
            setExpiresOn(value);
          }}
        />
      )}
      <p className={u.help}>{t("deliver.reviewed", { who: t(reviewerKey(detail.reviewer, section), { section: section ?? "" }) })}</p>
    </Screen>
  );
}

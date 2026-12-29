"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";
import { fullDate, moment } from "@/lib/dates";
import { REQUEST_AREAS } from "@/lib/requests/areas";
import { roster } from "@/lib/roster";
import type { MemberDocument, MemberDocuments as Documents, Signature } from "@/lib/roster/types";
import { saveFile } from "@/lib/save-file";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { ProblemText } from "../ProblemText";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusChip, type Status } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

/** What the round asks of somebody. Reading it opens no file and no health: only how each thing is. */
export function MemberDocuments({ memberId }: { memberId: string }) {
  const [documents, reload] = useResource(useCallback((signal: AbortSignal) => roster.documents(memberId, signal), [memberId]));
  return (
    <ResourceView resource={documents} onRetry={reload}>
      {(data) => (
        <>
          <Refused documents={data} />
          <Round {...data} />
        </>
      )}
    </ResourceView>
  );
}

/** A «No», before anything else and in words: whoever takes the photos has to know. */
function Refused({ documents: { documents } }: { documents: Documents }) {
  const t = useTexts();
  const refused = documents.filter(({ signature }) => signature?.answer === "no").map(({ documentType }) => documentType.name);
  if (refused.length === 0) return null;
  return (
    <Notice tone="attention">
      <p className="text-strong">{t("member.refused.title", { names: refused.join(", ") })}</p>
      <p>{t("member.refused.text")}</p>
    </Notice>
  );
}

function Round({ upToDate, total, documents }: Documents) {
  const t = useTexts();
  return (
    <Section level={2} title={t("member.documents")} note={documents.length > 0 ? t("member.documents.count", { upToDate, total }) : undefined}>
      {documents.length === 0 ? (
        <p>{t("member.documents.none")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line border-t border-line">
          {documents.map((document) => (
            <Document key={document.documentType.id} document={document} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function statusOf(t: ReturnType<typeof useTexts>, { status, counts, signature }: MemberDocument): Status {
  if (signature) return { kind: signature.answer === "no" ? "note" : "done", label: t(`member.signature.${signature.answer}`) };
  switch (status) {
    case "missing":
      return counts ? { kind: "action", label: t("member.documents.state.missing") } : { kind: "neutral", label: t("member.documents.state.optional") };
    case "expired":
      return { kind: counts ? "action" : "neutral", label: t("member.documents.state.expired") };
    case "in-review":
      return { kind: "neutral", label: t("member.documents.state.in-review") };
    default:
      return { kind: "done", label: t(`member.documents.state.${status}`) };
  }
}

function Document({ document }: { document: MemberDocument }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const { documentType, requested, openRequestId, current, signature } = document;
  const note = [requested && t("member.documents.requested"), !documentType.mandatory && !requested && t("member.documents.optional")].filter(Boolean).join(" · ");
  const hasActions = openRequestId !== undefined || signature !== undefined;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4 last:pb-0 compact:gap-y-1 compact:py-3 @min-[36rem]:grid @min-[36rem]:grid-cols-[minmax(0,1fr)_auto_fit-content(45%)] @min-[36rem]:gap-x-2">
      <p className="min-w-0 wrap-anywhere">
        <span className="text-strong">{documentType.name}</span>
        {note && <span className="text-small text-ink-soft"> · {note}</span>}
      </p>
      <StatusChip {...statusOf(t, document)} className={hasActions ? undefined : "@min-[36rem]:col-span-2 @min-[36rem]:justify-self-end"} />
      {(current?.expiresOn || signature) && (
        <div className="flex w-full flex-col gap-1 wrap-anywhere @min-[36rem]:col-start-1 @min-[36rem]:row-start-2">
          {current?.expiresOn && <p className="text-small text-ink-soft">{t("member.documents.expires", { date: fullDate(current.expiresOn, timeZone, locale) })}</p>}
          {signature && <Signed signature={signature} />}
        </div>
      )}
      {hasActions && (
        <div className="flex max-w-full flex-wrap justify-end gap-2 @min-[36rem]:col-start-3 @min-[36rem]:row-start-1">
          {signature && <SignatureCopy id={signature.id} name={documentType.name} />}
          {openRequestId && (
            <Button asChild size="sm">
              <Link href={`${REQUEST_AREAS.documents}/${openRequestId}`} prefetch={false}>{t("member.documents.review")}</Link>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** Who signed, when, as what and which text. It is the family's: here it is only read. */
function Signed({ signature: { signedBy, capacity, signedAt, textVersion, authorizationConfirmed } }: { signature: Signature }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  return (
    <>
      <p className="text-small text-ink-soft">
        {t("member.signature.by", {
          person: `${signedBy.name} ${signedBy.surnames}`,
          capacity: t(`member.signature.${capacity}`),
          date: moment(signedAt, timeZone, locale),
          version: textVersion,
        })}
      </p>
      {capacity === "on-behalf" && authorizationConfirmed === false && <p className="text-small">{t("member.signature.unconfirmed")}</p>}
    </>
  );
}

function SignatureCopy({ id, name }: { id: string; name: string }) {
  const t = useTexts();
  const { isBusy, problem, run } = useAction(async () => saveFile(await roster.signatureCopy(id), t("member.signature.file")));
  return (
    <div className="flex max-w-full flex-col items-start gap-2">
      <Button size="sm" aria-disabled={isBusy} className="text-left" onClick={() => void run()}>
        <Download aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 compact:size-icon-sm" />
        <span className="min-w-0 wrap-anywhere">{isBusy ? t("common.busy") : t("member.signature.copy", { name })}</span>
      </Button>
      <ProblemText problem={problem} />
    </div>
  );
}

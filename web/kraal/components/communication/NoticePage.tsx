"use client";

import { useCallback } from "react";
import { notices } from "@/lib/communication";
import { personName, readOf, when } from "@/lib/communication/describe";
import { COMMUNICATION, NOTICES } from "@/lib/communication/routes";
import type { SentNotice } from "@/lib/communication/types";
import { families } from "@/lib/counts";
import { useResource } from "@/lib/use-resource";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { ArrivedPanel } from "./ArrivedPanel";
import { FigurePanel } from "../FigurePanel";

/** One notice, as it went out, and how it has arrived. */
export function NoticePage({ id }: { id: string }) {
  const t = useTexts();
  const [notice, reload] = useResource(useCallback((signal: AbortSignal) => notices.one(id, signal), [id]));
  return (
    <KraalPage
      title={notice.status === "ready" ? t("notices.of.section", { section: notice.data.section.name }) : t("notices.notice")}
      trail={[{ label: t("nav.communication"), href: COMMUNICATION }, { label: t("notices.title"), href: NOTICES }]}
    >
      <ResourceView resource={notice} onRetry={reload}>
        {(data) => <Sent notice={data} />}
      </ResourceView>
    </KraalPage>
  );
}

function Sent({ notice }: { notice: SentNotice }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const { timeZone } = useFrame().workspace.group;
  const { read, recipients } = readOf(notice);
  return (
    <PageLayout
      summary={
        <>
          <FigurePanel figure={t("notices.of", { read, recipients })} text={t("reading.people")} />
          <ArrivedPanel {...notice} sentTo={families(t, notice.families)} />
        </>
      }
    >
      <Section level={2} title={personName(notice.sender) ?? t("notices.noSender")} note={when(t, notice.sentAt, { today, timeZone }, locale)}>
        <p className="max-w-reading-max whitespace-pre-line wrap-anywhere">{notice.text}</p>
      </Section>
      <Notice>
        <p>{t("notices.fixed")}</p>
      </Notice>
    </PageLayout>
  );
}

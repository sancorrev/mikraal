"use client";

import Link from "next/link";
import { useId } from "react";
import { moment } from "@/lib/dates";
import { versionHref, writeTextHref } from "@/lib/document-types/routes";
import { textDraftOf, textGap, type Reach } from "@/lib/document-types/text";
import type { DocumentType, TextVersion } from "@/lib/document-types/types";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { Section } from "../Section";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { PublishedText } from "./PublishedText";

interface TypeTextProps {
  type: DocumentType;
  versions: readonly TextVersion[];
  reach: Reach;
  /** Whoever may write a new one. */
  canWrite: boolean;
}

/** The text the families sign: the one in force and the ones before. */
export function TypeText({ type, versions, reach, canWrite }: TypeTextProps) {
  const t = useTexts();
  const titleId = useId();
  const [current, ...before] = versions;
  const write = canWrite && (
    <Button asChild variant="secondary" size="lg" className="tablet:self-start">
      <Link href={writeTextHref(type.id)}>{t(current ? "texts.writeNew" : "texts.writeFirst")}</Link>
    </Button>
  );
  if (!current) {
    return (
      <Section level={2} title={t("texts.title")}>
        <StatusChip kind="action" label={t("types.state.noText")} className="self-start" />
        <p>{t("texts.none")}</p>
        {write}
      </Section>
    );
  }
  return (
    <>
      {/* Not a card: the choices would not be told from it. */}
      <section aria-labelledby={titleId} className="flex flex-col gap-4">
        <h2 id={titleId} className="text-heading">{t("texts.current", { version: current.version })}</h2>
        <p className="text-small text-ink-soft"><PublishedOn version={current} /></p>
        {textGap(textDraftOf(current), reach) && <Notice>{t("texts.incomplete")}</Notice>}
        <PublishedText type={type} version={current} />
        <p>{t("texts.fixed")}</p>
        {write}
      </section>
      {before.length > 0 && (
        <Section level={2} title={t("texts.history")}>
          <ul className="flex flex-col gap-4">
            {before.map((version) => (
              <li key={version.id} className="flex flex-col items-start gap-2 tablet:flex-row tablet:items-center tablet:justify-between">
                <span className="flex flex-col">
                  <span className="text-strong">{t("texts.version", { version: version.version })}</span>
                  <span className="text-small text-ink-soft"><PublishedOn version={version} /></span>
                </span>
                <Button asChild variant="plain">
                  <Link href={versionHref(type.id, version.version)}>{t("texts.readVersion", { version: version.version })}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

/** When, and whether it asked everybody to sign again. The contract does not say who published it. */
export function PublishedOn({ version: { version, publishedAt, requiresNewSignature } }: { version: TextVersion }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const published = t("texts.publishedOn", { date: moment(publishedAt, timeZone, locale) });
  if (version === 1) return published;
  return `${published} ${t(requiresNewSignature ? "texts.askedAgain" : "texts.notAskedAgain")}`;
}

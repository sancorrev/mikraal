"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import { fullDate, moment } from "@/lib/dates";
import { healthRecords } from "@/lib/health";
import { blocksOf } from "@/lib/health/blocks";
import type { HealthRecord } from "@/lib/health/types";
import { healthOffer } from "@/lib/health/viewer";
import { REQUEST_AREAS } from "@/lib/requests/areas";
import type { MemberRecord } from "@/lib/roster/types";
import { useOpening } from "@/lib/use-opening";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { Section } from "../Section";
import { useTexts, useTextsLocale } from "../Texts";
import { Unanswered } from "../Unanswered";
import { Button } from "../ui/button";
import { ClosedHealth } from "./ClosedHealth";
import { HealthSheet } from "./HealthSheet";

type Member = Pick<MemberRecord, "id" | "section">;

/** The block of the record: closed until somebody asks, and for whoever does not see it, only who does. */
export function MemberHealth({ member }: { member: Member }) {
  const t = useTexts();
  const { summary, workspace } = useFrame();
  const offer = healthOffer(summary, workspace.person.roles, member.section?.id);
  return (
    <Section level={2} title={t("member.health")}>
      {offer === "offered" ? (
        <Record memberId={member.id} />
      ) : (
        <p>
          {offer === "unknown"
            ? t("member.health.unknown")
            : member.section
              ? t("member.health.others", { section: member.section.name })
              : t("member.health.group")}
        </p>
      )}
    </Section>
  );
}

function Record({ memberId }: { memberId: string }) {
  const t = useTexts();
  const { opening, open, close } = useOpening(useCallback((signal: AbortSignal) => healthRecords.open(memberId, signal), [memberId]));
  const block = useRef<HTMLDivElement>(null);
  const isOpen = opening.status === "open";
  const wasOpen = useRef(false);
  useEffect(() => {
    // The button that was pressed is gone, both ways: the keyboard stays in the block.
    if (isOpen !== wasOpen.current) block.current?.focus({ preventScroll: true });
    wasOpen.current = isOpen;
  }, [isOpen]);

  return (
    <div ref={block} tabIndex={-1} className="flex flex-col gap-5 rounded-card">
      {opening.status === "open" ? (
        <>
          <p className="text-small text-ink-soft">{t("health.recorded")}</p>
          <OpenRecord record={opening.data} />
          <Button variant="plain" className="self-start" onClick={close}>
            {t("member.health.close")}
          </Button>
        </>
      ) : (
        <ClosedHealth
          openLabel={t("member.health.open")}
          isOpening={opening.status === "opening"}
          problem={opening.status === "failed" ? opening.problem : undefined}
          onOpen={open}
        />
      )}
    </div>
  );
}

/** The last approved version. What is waiting to be reviewed is said, not shown: it is opened on its own. */
function OpenRecord({ record: { approved, pendingChange, form, unreadable } }: { record: HealthRecord }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const by = approved?.reviewedBy;
  const reviewed = approved && { date: fullDate(approved.reviewedAt, timeZone, locale) };
  return (
    <>
      {pendingChange && (
        <div className="flex flex-col items-start gap-3">
          <Notice>
            {t(approved ? "member.health.pending" : "member.health.pendingFirst", { date: moment(pendingChange.submittedAt, timeZone, locale) })}
          </Notice>
          <Button asChild variant="plain">
            <Link href={`${REQUEST_AREAS.health}/${pendingChange.id}`} prefetch={false}>{t("member.health.pending.open")}</Link>
          </Button>
        </div>
      )}
      {unreadable ? (
        <p>{t("errors.health-record-unreadable")}</p>
      ) : approved ? (
        <>
          <HealthSheet content={approved.content} fields={form.fields} blocks={blocksOf(form.fields, approved.content)} />
          <p className="text-small text-ink-soft">
            {by ? t("member.health.reviewed", { ...reviewed, person: `${by.name} ${by.surnames}` }) : t("member.health.reviewedOn", reviewed)}
          </p>
        </>
      ) : (
        <div className="flex flex-col gap-1">
          <Unanswered text={t("member.health.none")} />
          <p>{t("member.health.none.text")}</p>
        </div>
      )}
    </>
  );
}

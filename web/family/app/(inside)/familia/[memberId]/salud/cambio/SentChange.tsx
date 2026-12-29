"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ChangedBlocks } from "@/components/inside/ChangedBlocks";
import { HealthGate, HealthMissing, useHealthRecord } from "@/components/inside/health/HealthGate";
import { RecordBlocks } from "@/components/inside/health/RecordBlocks";
import { useInside } from "@/components/inside/InsideProvider";
import { Title } from "@/components/inside/pieces";
import { Loading, Staleness } from "@/components/inside/states";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { ButtonLink, SquareLink } from "@/components/ui";
import { weekdayDate } from "@/lib/dates";
import { shortName } from "@/lib/groups/names";
import { changedBlocks } from "@/lib/health/changes";
import type { Whose } from "@/lib/whose";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";

/** 27 · «Ver el cambio»: what was sent and the group has not reviewed yet. */
export function SentChangeScreen({ place }: { place: string }) {
  const back = `/familia/${place}/salud`;
  return <HealthGate place={place} back={back}>{(whose) => <Loaded whose={whose} back={back} />}</HealthGate>;
}

function Loaded({ whose, back }: { whose: Whose; back: string }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { group } = useInside();
  const loaded = useHealthRecord(whose);
  const record = loaded.data;
  const change = record?.pendingChange;
  // Reviewed meanwhile: the record tells how it ended.
  const over = Boolean(record && !change);
  useEffect(() => {
    if (over) router.replace(back);
  }, [over, router, back]);
  if (!record) return <HealthMissing whose={whose} back={back} loaded={loaded} />;
  if (!change) return <main className={u.page}><Loading /></main>;
  const { fields } = record.form;
  return (
    <Screen
      gap={28}
      offlineMessage="inside.offlineShort"
      header={
        <>
          <SquareLink href={back} label={t("common.back")} />
          {!whose.isMe && <p className={s.who}>{whose.name}</p>}
        </>
      }
      actions={
        record.canSubmit && (
          <>
            <ButtonLink href={`/familia/${whose.place}/salud/rellenar`} arrow>{t("health.sendAnother")}</ButtonLink>
            <p className={u.help}>{t("health.replaces")}</p>
          </>
        )
      }
    >
      <div className={s.heading}>
        <Title as="h1" size={44}>{t("health.sentChange")}</Title>
        <p className={u.help17}>{t("home.inReviewSince", { date: weekdayDate(locale, change.submittedAt) })}.</p>
      </div>
      <Staleness at={loaded.at} error={loaded.error} />
      {record.approved ? (
        <>
          <ChangedBlocks blocks={changedBlocks(t, record.approved.content, change.submitted, fields, whose)} />
          <p className={u.help17}>{t("health.restSame")}</p>
        </>
      ) : (
        <RecordBlocks content={change.submitted} fields={fields} person={whose} groupName={group && shortName(group.name)} />
      )}
    </Screen>
  );
}

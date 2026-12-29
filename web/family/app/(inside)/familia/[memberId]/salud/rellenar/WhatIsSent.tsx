"use client";

import { ChangedBlocks } from "@/components/inside/ChangedBlocks";
import { RecordBlocks } from "@/components/inside/health/RecordBlocks";
import { useT } from "@/components/Locale";
import { changedBlocks } from "@/lib/health/changes";
import type { Person } from "@/lib/health/describe";
import type { HealthContent, HealthFormField } from "@/lib/health/types";
import u from "@/components/inside/inside.module.css";

export interface Sending {
  /** What the group has approved, if anything: what changes is told against it. */
  approved?: HealthContent;
  content: HealthContent;
  fields: readonly HealthFormField[];
  person: Person;
  groupName?: string;
}

/** Only what changes or, when the group has nothing yet, the whole record. */
export function WhatIsSent({ approved, content, fields, person, groupName }: Sending) {
  const t = useT();
  if (!approved) return <RecordBlocks content={content} fields={fields} person={person} groupName={groupName} />;
  return (
    <>
      <ChangedBlocks blocks={changedBlocks(t, approved, content, fields, person)} />
      <p className={u.help17}>{t("health.restSame")}</p>
    </>
  );
}

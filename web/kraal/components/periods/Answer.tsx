"use client";

import { moment } from "@/lib/dates";
import type { Confirmation } from "@/lib/periods/types";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Unanswered } from "../Unanswered";

const BLOCKS = ["data", "guardians", "documents", "health"] as const;

/**
 * What a family said of each part. If the server does not send the health, nothing is said of it: not even that there is
 * something this person does not see. It is a list and not a table on purpose (docs/diseno/guia-web-kraal.md).
 */
export function Answer({ answer: { member, blocks, confirmedAt, confirmedBy, capacity } }: { answer: Confirmation }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const facts = BLOCKS.flatMap((block) => {
    const said = blocks[block];
    return said ? [{ label: t(`periods.block.${block}`), value: <Said answer={said} /> }] : [];
  });
  return (
    <li className="flex flex-col gap-3 py-4 last:pb-0 compact:py-3 @min-[42rem]:grid @min-[42rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @min-[42rem]:gap-x-6">
      <div className="flex flex-col">
        <span className="text-strong">{member.name} {member.surnames}</span>
        <span className="text-small text-ink-soft">
          {[
            member.section?.name,
            t(`periods.responded.${capacity}`, { person: `${confirmedBy.name} ${confirmedBy.surnames}`, date: moment(confirmedAt, timeZone, locale) }),
          ].filter(Boolean).join(" · ")}
        </span>
      </div>
      <Facts size="narrow" facts={facts} />
    </li>
  );
}

function Said({ answer }: { answer: NonNullable<Confirmation["blocks"]["health"]> }) {
  const t = useTexts();
  const label = t(`periods.answer.${answer}`);
  // There was nothing written: it is not «everything is the same», and it does not look like it.
  if (answer === "not-filled") return <Unanswered text={label} />;
  return <StatusChip kind={answer === "unchanged" ? "done" : "note"} label={label} />;
}

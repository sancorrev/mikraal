"use client";

import Link from "next/link";
import { fullDate } from "@/lib/dates";
import { PERIODS } from "@/lib/periods/routes";
import type { Period } from "@/lib/periods/types";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

/** The way from the roster to the reviews that have been asked for, with how the open one goes. */
export function CurrentPeriod({ all }: { all: readonly Period[] }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  if (all.length === 0) return null;
  const current = all.find(({ open }) => open);
  const see = (
    <Button asChild size="sm">
      <Link href={PERIODS}>{t("periods.see")}</Link>
    </Button>
  );
  if (!current) return <div>{see}</div>;
  return (
    <Notice action={see}>
      <p>
        {t("periods.current", {
          date: fullDate(current.deadline, timeZone, locale),
          responded: current.responded,
          total: current.responded + current.pending,
        })}
      </p>
    </Notice>
  );
}

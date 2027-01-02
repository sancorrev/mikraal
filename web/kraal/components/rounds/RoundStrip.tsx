"use client";

import Link from "next/link";
import { members } from "@/lib/counts";
import { fullDate } from "@/lib/dates";
import { rounds } from "@/lib/rounds";
import { nextRoundOf, renewalInSummary } from "@/lib/rounds/current";
import { NEW_ROUND, roundHref } from "@/lib/rounds/routes";
import { useResource } from "@/lib/use-resource";
import { plansRounds } from "@/lib/workspace/plans";
import { useFrame } from "../frame/FrameContext";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

/** The way from the roster to the next round. Nothing is said to whoever neither plans it nor handles who leaves. */
export function RoundStrip() {
  return plansRounds(useFrame().workspace.person.roles) ? <Planned /> : <WhoLeaves />;
}

function Planned() {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const { timeZone } = useFrame().workspace.group;
  const [all] = useResource(rounds.list);
  // The roster is what the page is for: if this fails, it goes without it.
  if (all.status !== "ready") return null;
  const next = nextRoundOf(all.data, today);
  if (next.is === "missing") {
    return (
      <div className="flex flex-wrap gap-2">
        <See href={NEW_ROUND} label={t("rounds.prepare")} />
        {next.running && <See href={roundHref(next.running.id)} label={t("renewal.see.of", { round: next.running.name })} />}
      </div>
    );
  }
  const { round } = next;
  const date = round.renewalDeadline && fullDate(round.renewalDeadline, timeZone, locale);
  const isOver = round.renewalDeadline !== undefined && round.renewalDeadline < today;
  return (
    <Notice action={<See href={roundHref(round.id)} label={t(next.is === "renewing" ? "renewal.see" : "rounds.review")} />}>
      <p>{next.is === "prepared" ? t("rounds.strip.prepared", { round: round.name }) : t(isOver ? "renewal.strip.over" : "renewal.strip.open", { round: round.name, date: date ?? "" })}</p>
    </Notice>
  );
}

function WhoLeaves() {
  const t = useTexts();
  const { summary } = useFrame();
  const renewal = summary.status === "ready" ? renewalInSummary(summary.data) : undefined;
  if (!renewal) return null;
  const { roundId, notContinuing: count } = renewal;
  return (
    <Notice action={<See href={roundHref(roundId)} label={t("renewal.see")} />}>
      <p>{count === 0 ? t("renewal.strip.nobodyLeaves") : t(count === 1 ? "renewal.strip.leaves.one" : "renewal.strip.leaves.many", { members: members(t, count) })}</p>
    </Notice>
  );
}

const See = ({ href, label }: { href: string; label: string }) => (
  <Button asChild size="sm">
    <Link href={href}>{label}</Link>
  </Button>
);

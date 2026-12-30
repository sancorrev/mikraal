"use client";

import { Ban, UserPlus } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { activities } from "@/lib/activities";
import { dayOf, shortDay } from "@/lib/activities/days";
import { isOver } from "@/lib/activities/describe";
import { ACTIVITIES, editActivityHref } from "@/lib/activities/routes";
import type { Activity, Candidate, Signups } from "@/lib/activities/types";
import { useResource } from "@/lib/use-resource";
import { DoneNotice } from "../DoneNotice";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ReviewDialog } from "../review/ReviewDialog";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { About } from "./About";
import { AskedDialog, type Asked } from "./AskedDialog";
import { Figures } from "./Figures";
import { HealthRecords } from "./HealthRecords";
import { SignupsTable } from "./SignupsTable";
import { Summary } from "./Summary";
import { ToSign } from "./ToSign";
import { WaitingList } from "./WaitingList";

interface Loaded {
  activity: Activity;
  /** Only of a published one that takes sign-ups. */
  going?: { signups: Signups; candidates: readonly Candidate[] };
}

async function load(id: string, today: string, signal: AbortSignal): Promise<Loaded> {
  const activity = await activities.one(id, signal);
  if (activity.status !== "published" || !activity.signUp) return { activity };
  const [signups, candidates] = await Promise.all([
    activities.signups(id, signal),
    isOver(activity, today) ? [] : activities.candidates(id, signal),
  ]);
  return { activity, going: { signups, candidates } };
}

/** Who goes, what each one lacks and, at the right, what the activity is. */
export function ActivityPage({ id }: { id: string }) {
  const t = useTexts();
  const today = useToday();
  const [resource, reload] = useResource(useCallback((signal: AbortSignal) => load(id, today, signal), [id, today]));
  const [asked, setAsked] = useState<Asked>();
  const [done, setDone] = useState<string>();
  const loaded = resource.status === "ready" ? resource.data : undefined;
  const candidates = loaded?.going?.candidates ?? [];
  const settle = (text: string) => {
    setDone(text);
    reload();
  };
  return (
    <KraalPage
      title={loaded?.activity.title ?? t("nav.activities")}
      trail={[{ label: t("nav.activities"), href: ACTIVITIES }]}
      action={candidates.length > 0 ? { label: t("activities.signUp"), icon: UserPlus, onSelect: () => setAsked({ what: "signUp", candidates }) } : undefined}
    >
      <ResourceView resource={resource} onRetry={reload}>
        {(data) => <Page {...data} today={today} done={done} onAsk={setAsked} onDone={settle} />}
      </ResourceView>
      <ReviewDialog isOpen={asked !== undefined} onOpenChange={() => setAsked(undefined)}>
        {loaded && asked && (
          <AskedDialog
            asked={asked}
            activity={loaded.activity}
            onDone={(text) => {
              setAsked(undefined);
              settle(text);
            }}
            onOvertaken={() => {
              setAsked(undefined);
              setDone(undefined);
              reload();
            }}
          />
        )}
      </ReviewDialog>
    </KraalPage>
  );
}

interface PageProps extends Loaded {
  today: string;
  done: string | undefined;
  onAsk: (asked: Asked) => void;
  onDone: (text: string) => void;
}

function Page({ activity, going, today, done, onAsk, onDone }: PageProps) {
  const t = useTexts();
  const { status, canManage } = activity;
  const canChange = canManage && status === "published" && !isOver(activity, today);
  return (
    <PageLayout
      summary={
        <>
          <Summary activity={activity} today={today} canChange={canChange} onPlaces={() => onAsk({ what: "places" })} />
          {going && <WaitingList activity={activity} signups={going.signups} canOffer={canChange} onOffer={(signup) => onAsk({ what: "offer", signup })} />}
        </>
      }
      actions={
        <>
          {going && <HealthRecords signups={going.signups.signups} />}
          {canChange && (
            <Button variant="ghost" className="self-center text-ink-soft hover:text-ink" onClick={() => onAsk({ what: "cancel" })}>
              <Ban aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
              {t("activities.cancel")}
            </Button>
          )}
        </>
      }
    >
      <HowItIs activity={activity} />
      <DoneNotice text={done} />
      {going && (
        <>
          <ToSign activity={activity} signups={going.signups} onReminded={onDone} />
          <Figures signUp={activity.signUp!} summary={going.signups.summary} today={today} />
          <SignupsTable signups={going.signups} />
        </>
      )}
      <About activity={activity} />
    </PageLayout>
  );
}

/** What is not usual of it: that it is cancelled, or that nobody else sees it yet. */
function HowItIs({ activity: { id, status, type, cancelledAt, timeZone, canManage } }: { activity: Activity }) {
  const t = useTexts();
  const locale = useTextsLocale();
  if (status === "draft") {
    return (
      <Notice
        action={
          canManage && (
            <Button asChild size="sm">
              <Link href={editActivityHref(id)}>{t("activities.draft.continue")}</Link>
            </Button>
          )
        }
      >
        <p>{t("activities.draft.notice")}</p>
      </Notice>
    );
  }
  if (status !== "cancelled" || !cancelledAt) return null;
  return (
    <Notice>
      <p>{t(type === "council" ? "activities.cancelled.kraal" : "activities.cancelled.families", { date: shortDay(dayOf(cancelledAt, timeZone), locale) })}</p>
    </Notice>
  );
}

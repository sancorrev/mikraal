import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useId } from "react";
import { activities } from "@/lib/activities";
import { ahead } from "@/lib/activities/days";
import { forWhomFirst, howFull, howItGoes, isOver } from "@/lib/activities/describe";
import { ACTIVITIES, activityHref } from "@/lib/activities/routes";
import type { Activity } from "@/lib/activities/types";
import { useResource } from "@/lib/use-resource";
import { DateLeaf } from "../activities/DateMark";
import { useToday } from "../frame/use-today";
import { ResourceView } from "../states/ResourceView";
import { StatusText } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

const SHOWN = 4;

/** What comes next and how each one goes. Only those with sign-ups: with the rest there is nothing to do. */
export function NextActivities() {
  const t = useTexts();
  const id = useId();
  const today = useToday();
  const [coming, reload] = useResource(useCallback((signal: AbortSignal) => activities.list(ahead(today), signal), [today]));
  return (
    <section aria-labelledby={id}>
      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between border-b border-line pr-1 pl-4 compact:py-2">
          <h2 id={id} className="text-strong">{t("home.activities")}</h2>
          <Button asChild variant="ghost" size="sm" className="px-3">
            <Link href={ACTIVITIES}>{t("home.activities.all")}</Link>
          </Button>
        </div>
        <ResourceView resource={coming} onRetry={reload}>
          {(data) => {
            const next = data.activities.filter((one) => one.status === "published" && one.signUp && !isOver(one, today)).slice(0, SHOWN);
            if (next.length === 0) return <p className="p-4 text-ink-soft">{t("home.activities.none")}</p>;
            return (
              <ul className="divide-y divide-line">
                {next.map((activity) => (
                  <Row key={activity.id} activity={activity} today={today} />
                ))}
              </ul>
            );
          }}
        </ResourceView>
      </Card>
    </section>
  );
}

/** The whole line opens it. */
function Row({ activity, today }: { activity: Activity; today: string }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { id, title, dates, signUp, signups } = activity;
  const state = howItGoes(t, activity, today);
  const whom = forWhomFirst(t, activity, locale);
  return (
    <li className="relative flex items-center gap-3 py-3 pr-3 pl-4 transition-state hover:bg-muted compact:gap-4 compact:py-2">
      <DateLeaf dates={dates} />
      <span className="flex min-w-0 flex-1 flex-col gap-1 tablet:flex-row tablet:items-center tablet:gap-4">
        <span className="flex min-w-0 flex-1 flex-col gap-1 compact:gap-0">
          <Link
            href={activityHref(id)}
            prefetch={false}
            className="text-strong wrap-anywhere after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus"
          >
            {title}
          </Link>
          <span className="text-small text-ink-soft">
            {signups ? t("home.activities.line", { sections: whom, taken: howFull(t, signups, signUp?.places) }) : whom}
          </span>
        </span>
        {state && (
          <span className="tablet:w-40">
            <StatusText {...state} />
          </span>
        )}
      </span>
      <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft compact:size-icon-sm" />
    </li>
  );
}

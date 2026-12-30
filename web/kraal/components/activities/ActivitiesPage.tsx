"use client";

import { CalendarDays, Plus, Search } from "lucide-react";
import { useCallback, useState } from "react";
import { activities } from "@/lib/activities";
import { ahead, behind } from "@/lib/activities/days";
import { isOver, prepares } from "@/lib/activities/describe";
import { NEW_ACTIVITY } from "@/lib/activities/routes";
import type { Activity, ActivityList } from "@/lib/activities/types";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import { isFound } from "@/lib/search";
import { useResource } from "@/lib/use-resource";
import { ChoiceFilter } from "../ChoiceFilter";
import { FilterSelect } from "../FilterSelect";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { SearchField } from "../SearchField";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { useTexts } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Card } from "../ui/card";
import { ActivityTable } from "./ActivityTable";

/** What is coming, by date. Whoever prepares them also has the drafts. */
export function ActivitiesPage() {
  const t = useTexts();
  const today = useToday();
  const [coming, reload] = useResource(useCallback((signal: AbortSignal) => activities.list(ahead(today), signal), [today]));
  const canPrepare = coming.status === "ready" && prepares(coming.data.managesFor);
  return (
    <KraalPage title={t("nav.activities")} action={canPrepare ? { label: t("activities.new"), icon: Plus, href: NEW_ACTIVITY } : undefined}>
      <ResourceView resource={coming} onRetry={reload}>
        {(data) => <Calendar coming={data} today={today} />}
      </ResourceView>
    </KraalPage>
  );
}

type Which = "next" | "drafts" | "past";

function Calendar({ coming, today }: { coming: ActivityList; today: string }) {
  const t = useTexts();
  const [which, setWhich] = useState<Which>("next");
  const [section, setSection] = useState(EVERY);
  const [written, setWritten] = useState("");
  // What went by is only asked for when somebody wants to see it, and then it stays.
  const [wantsPast, setWantsPast] = useState(false);
  const loadPast = useCallback(async (signal: AbortSignal) => (await activities.list(behind(today), signal)).activities.reverse(), [today]);
  const [past, reloadPast] = useResource(wantsPast ? loadPast : undefined);

  const drafts = coming.activities.filter(({ status }) => status === "draft");
  const next = coming.activities.filter((one) => one.status !== "draft" && !isOver(one, today));
  const sections = choicesOf([...coming.managesFor.sections, ...[...next, ...(past.status === "ready" ? past.data : [])].flatMap((one) => one.sections)]);
  const chosen = inUse(section, sections);
  const isShown = ({ title, allSections, sections: theirs }: Activity) =>
    (chosen === EVERY || allSections || theirs.some(({ id }) => id === chosen)) && isFound(title, written);
  const results = (all: readonly Activity[]) => (
    <ActivityTable
      rows={all.filter(isShown)}
      today={today}
      empty={
        <Card>
          {all.length > 0 ? (
            <StateMessage icon={Search} title={t("activities.none.title")} text={t("activities.none.text")} />
          ) : (
            <StateMessage icon={CalendarDays} title={t(`activities.empty.${which}.title`)} text={t(`activities.empty.${which}.text`)} />
          )}
        </Card>
      }
    />
  );

  return (
    <div className="flex flex-col gap-4 compact:gap-3">
      <Toolbar>
        <SearchField label={t("activities.search")} value={written} onChange={setWritten} className="compact:w-sidebar-width" />
        <FilterSelect
          label={t("activities.which")}
          options={[
            { id: "next", label: t("activities.which.next"), count: next.length },
            ...(prepares(coming.managesFor) ? [{ id: "drafts" as const, label: t("activities.which.drafts"), count: drafts.length }] : []),
            { id: "past", label: t("activities.which.past") },
          ]}
          value={which}
          onChange={(id: Which) => {
            setWhich(id);
            if (id === "past") setWantsPast(true);
          }}
        />
        <ChoiceFilter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={chosen} onChange={setSection} />
      </Toolbar>
      {which === "past" ? (
        <ResourceView resource={past} onRetry={reloadPast}>
          {(data) => results(data.filter((one) => one.status !== "draft" && isOver(one, today)))}
        </ResourceView>
      ) : (
        results(which === "drafts" ? drafts : next)
      )}
    </div>
  );
}

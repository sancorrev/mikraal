"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { useFrame } from "@/components/frame/FrameContext";
import { StatusText } from "@/components/StatusChip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateLeaf } from "./ActivitiesPage";
import { capital, forWhom, howItGoes, inLine, placed, TODAY, useActivities, useViewer, type Activity } from "./data";

const SHOWN = 4;

/** In the home: what comes next and how each one goes. The whole line opens it, and what it needs is the first thing there. */
export function NextActivities() {
  const { canManage } = useViewer();
  const id = useId();
  const offers = useFrame().workspace.destinations.includes("activities");
  const next = useActivities().filter(({ status, to, terms }) => status === "published" && to >= TODAY && terms).slice(0, SHOWN);
  if (!offers) return null;
  return (
    <section aria-labelledby={id}>
      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between border-b border-line pr-1 pl-4 compact:py-2">
          <h2 id={id} className="text-strong">Próximas actividades</h2>
          <Button asChild variant="ghost" size="sm" className="px-3"><Link href="/actividades">Ver todas</Link></Button>
        </div>
        <ul className="divide-y divide-line">
          {next.map((activity) => <Row key={activity.id} activity={activity} canManage={canManage} />)}
        </ul>
      </Card>
    </section>
  );
}

function Row({ activity, canManage }: { activity: Activity; canManage: boolean }) {
  const { terms } = activity, state = howItGoes(activity, canManage), waiting = inLine(activity).length;
  return (
    <li className="relative flex items-center gap-3 py-3 pr-3 pl-4 transition-state hover:bg-muted compact:gap-4 compact:py-2">
      <DateLeaf {...activity} />
      <span className="flex min-w-0 flex-1 flex-col gap-1 tablet:flex-row tablet:items-center tablet:gap-4">
        <span className="flex min-w-0 flex-1 flex-col gap-1 compact:gap-0">
          <Link href={`/actividades/${activity.id}`} className="text-strong after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus">{activity.title}</Link>
          <span className="text-small text-ink-soft">{capital(forWhom(activity))}, {terms?.places ? `${placed(activity).length} de ${terms.places} plazas` : `van ${placed(activity).length}`}{waiting > 0 && `, ${waiting} en espera`}</span>
        </span>
        {state && <span className="tablet:w-40"><StatusText {...state} /></span>}
      </span>
      <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft compact:size-icon-sm" />
    </li>
  );
}

"use client";

import Link from "next/link";
import { useFrame } from "@/components/frame/FrameContext";
import { Section } from "@/components/Section";
import { StatusChip } from "@/components/StatusChip";
import { Button } from "@/components/ui/button";
import { DateCell, DateLeaf } from "./ActivitiesPage";
import { capital, forWhom, hasPlaceToOffer, howItGoes, inLine, placed, TODAY, unsigned, useActivities, useViewer, type Activity } from "./data";

const SHOWN = 4;

/** In the home: what comes next, how each one goes and the way to what it needs. */
export function NextActivities() {
  const { canManage } = useViewer();
  const offers = useFrame().workspace.destinations.includes("activities");
  const next = useActivities().filter(({ status, to, terms }) => status === "published" && to >= TODAY && terms).slice(0, SHOWN);
  if (!offers) return null;
  return (
    <Section level={2} title="Próximas actividades">
      <ul className="flex flex-col divide-y divide-line">
        {next.map((activity) => <Row key={activity.id} activity={activity} canManage={canManage} />)}
      </ul>
      <Button asChild size="sm" className="self-start"><Link href="/actividades">Ver todas</Link></Button>
    </Section>
  );
}

function Row({ activity, canManage }: { activity: Activity; canManage: boolean }) {
  const { terms } = activity, state = howItGoes(activity, canManage), waiting = inLine(activity).length;
  const toDo = !canManage ? "Abrir" : hasPlaceToOffer(activity) ? "Ofrecer plaza" : unsigned(activity).length ? "Ver quién falta" : "Abrir";
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0 tablet:items-center tablet:gap-4 compact:py-1">
      <span className="flex tablet:hidden"><DateLeaf {...activity} /></span>
      <span className="hidden tablet:flex"><DateCell {...activity} /></span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
      <span className="min-w-0 flex-1 basis-full tablet:basis-[10rem]">
        <span className="block text-strong">{activity.title}</span>
        <span className="block text-small text-ink-soft">{capital(forWhom(activity))}, {terms?.places ? `${placed(activity).length} de ${terms.places} plazas` : `van ${placed(activity).length}`}{waiting > 0 && `, ${waiting} en espera`}</span>
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {state && <StatusChip {...state} />}
        <Button asChild size="sm" variant={toDo === "Abrir" ? "ghost" : "quiet"}><Link href={`/actividades/${activity.id}`} aria-label={`${toDo}: ${activity.title}`}>{toDo}</Link></Button>
      </span>
      </span>
    </li>
  );
}

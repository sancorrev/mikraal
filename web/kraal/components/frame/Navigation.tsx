"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { isInside, type Destination, type DestinationId } from "@/lib/navigation/destinations";
import { waitingRequests } from "@/lib/requests/areas";
import type { Workspace } from "@/lib/workspace/types";
import { AccountMenu } from "../access/AccountMenu";
import { GroupMenu } from "../access/GroupMenu";
import { useTexts } from "../Texts";
import { Avatar } from "../ui/avatar";
import { useFrame } from "./FrameContext";

/** Group and round at the top, destinations, and the person with their role at the bottom. */
export function Navigation({ onNavigate, className }: { onNavigate?: () => void; className?: string }) {
  const t = useTexts();
  const { workspace, destinations, summary } = useFrame();
  const waiting = { applications: waitingRequests(summary) };
  const inPlace = (place: Destination["place"]) => destinations.filter((d) => d.place === place);
  return (
    <div className={cn("flex min-h-full flex-col gap-6 p-4", className)}>
      <GroupHeader group={workspace.group} groups={workspace.groups} />
      {destinations.length > 0 && (
        <nav aria-label={t("nav.label")} className="flex grow flex-col justify-between gap-5">
          <Destinations items={inPlace("main")} waiting={waiting} onNavigate={onNavigate} />
          <Destinations items={inPlace("end")} waiting={waiting} onNavigate={onNavigate} />
        </nav>
      )}
      <PersonFooter person={workspace.person} />
    </div>
  );
}

function GroupHeader({ group, groups }: Pick<Workspace, "group" | "groups">) {
  const t = useTexts();
  return (
    <GroupMenu groups={groups} activeId={group.id}>
      {/* The logo as it comes, never redrawn. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/mikraal-simbolo-morado.svg" alt="mikraal" className="size-avatar shrink-0" />
      <span className="flex min-w-0 flex-col wrap-anywhere">
        <span className="text-strong">{group.name}</span>
        {group.round && <span className="text-small text-ink-soft">{t("nav.round", { round: group.round })}</span>}
      </span>
    </GroupMenu>
  );
}

interface DestinationsProps {
  items: readonly Destination[];
  /** How many things wait for this person in each one. */
  waiting: Readonly<Partial<Record<DestinationId, number>>>;
  onNavigate?: () => void;
}

function Destinations({ items, waiting, onNavigate }: DestinationsProps) {
  const t = useTexts();
  const path = usePathname();
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {items.map(({ id, href, label, icon: Icon }) => (
        <li key={id}>
          <Link
            href={href}
            onClick={onNavigate}
            aria-current={isInside(path, href) ? "page" : undefined}
            className="pressable flex min-h-control flex-wrap items-center gap-3 corner px-4 py-3 text-strong transition-state hover:bg-muted-strong aria-[current=page]:bg-brand-soft"
          >
            <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
            {t(label)}
            {!!waiting[id] && (
              <>
                <span aria-hidden="true" className="ml-auto rounded-control bg-brand px-3 py-1 text-small-strong text-on-brand tabular-nums">
                  {waiting[id]}
                </span>
                <span className="sr-only">{t("nav.waiting", { count: waiting[id] })}</span>
              </>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PersonFooter({ person }: { person: Workspace["person"] }) {
  const t = useTexts();
  return (
    <AccountMenu className="mt-auto">
      <Avatar name={person.name} />
      <span className="flex min-w-0 flex-col wrap-anywhere">
        <span className="text-strong">{person.name}</span>
        {person.roles.map(({ role, section }) => (
          <span key={`${role} ${section?.id}`} className="text-small text-ink-soft">
            {t(`role.${role}`, { section: section?.name ?? "" })}
          </span>
        ))}
      </span>
    </AccountMenu>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { isInside, type Destination } from "@/lib/navigation/destinations";
import type { Workspace } from "@/lib/workspace/types";
import { useTexts } from "../Texts";
import { Avatar } from "../ui/avatar";
import { useFrame } from "./FrameContext";

/** Group and round at the top, destinations, and the person with their role at the bottom. */
export function Navigation({ onNavigate, className }: { onNavigate?: () => void; className?: string }) {
  const t = useTexts();
  const { workspace, destinations } = useFrame();
  const inPlace = (place: Destination["place"]) => destinations.filter((d) => d.place === place);
  return (
    <div className={cn("flex min-h-full flex-col gap-6 p-4", className)}>
      <GroupHeader group={workspace.group} />
      {destinations.length > 0 && (
        <nav aria-label={t("nav.label")} className="flex grow flex-col justify-between gap-5">
          <Destinations items={inPlace("main")} onNavigate={onNavigate} />
          <Destinations items={inPlace("end")} onNavigate={onNavigate} />
        </nav>
      )}
      <PersonFooter person={workspace.person} />
    </div>
  );
}

function GroupHeader({ group }: { group: { name: string; round?: string } }) {
  const t = useTexts();
  return (
    <div className="flex items-center gap-3 p-1">
      {/* The logo as it comes, never redrawn. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/mikraal-simbolo-morado.svg" alt="mikraal" className="size-avatar shrink-0" />
      <span className="flex min-w-0 flex-col wrap-anywhere">
        <span className="text-strong">{group.name}</span>
        {group.round && <span className="text-small text-ink-soft">{t("nav.round", { round: group.round })}</span>}
      </span>
    </div>
  );
}

function Destinations({ items, onNavigate }: { items: readonly Destination[]; onNavigate?: () => void }) {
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
            className="pressable flex min-h-control items-center gap-3 corner px-4 py-3 text-strong transition-state hover:bg-muted-strong aria-[current=page]:bg-brand-soft"
          >
            <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
            {t(label)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PersonFooter({ person }: { person: Workspace["person"] }) {
  const t = useTexts();
  return (
    <div className="mt-auto flex items-center gap-3 rounded-card bg-surface p-3">
      <Avatar name={person.name} />
      <span className="flex min-w-0 flex-col wrap-anywhere">
        <span className="text-strong">{person.name}</span>
        {person.roles.map(({ role, section }) => (
          <span key={`${role} ${section?.id}`} className="text-small text-ink-soft">
            {t(`role.${role}`, { section: section?.name ?? "" })}
          </span>
        ))}
      </span>
    </div>
  );
}

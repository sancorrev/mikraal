"use client";

import { ChevronsUpDown } from "lucide-react";
import { useId } from "react";
import type { GroupChoice } from "@/lib/workspace/types";
import { useTexts } from "../Texts";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { GroupChooser } from "./GroupChooser";

interface GroupMenuProps {
  groups: readonly GroupChoice[];
  activeId: string;
  /** The group's name and round, as they are always seen. */
  children: React.ReactNode;
}

/** The group at the top of the navigation. It is a button only for whoever works in several. */
export function GroupMenu({ groups, activeId, children }: GroupMenuProps) {
  const t = useTexts();
  const id = useId();
  if (groups.length < 2) return <div className="flex items-center gap-3 p-1">{children}</div>;
  return (
    <Popover>
      <PopoverTrigger className="flex items-center gap-3 w-full rounded-control p-1 text-left transition-state hover:bg-muted">
        {children}
        <span className="sr-only">{t("access.changeGroup")}</span>
        <ChevronsUpDown aria-hidden="true" strokeWidth={1.75} className="ml-auto size-icon-md shrink-0" />
      </PopoverTrigger>
      <PopoverContent align="start" aria-labelledby={id} className="flex max-w-sidebar-width flex-col gap-3">
        <h2 id={id} className="text-strong">
          {t("access.changeGroup")}
        </h2>
        <GroupChooser groups={groups} activeId={activeId} />
      </PopoverContent>
    </Popover>
  );
}

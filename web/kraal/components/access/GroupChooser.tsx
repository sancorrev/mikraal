"use client";

import { access } from "@/lib/access";
import { sessionWatch } from "@/lib/api";
import { useAction } from "@/lib/use-action";
import type { GroupChoice } from "@/lib/workspace/types";
import { ProblemText } from "../ProblemText";
import { Button, type ButtonProps } from "../ui/button";

interface GroupChooserProps extends Pick<ButtonProps, "size"> {
  groups: readonly GroupChoice[];
  /** The one this web is working with, if any. */
  activeId?: string;
}

/** The groups a person works in. Choosing one starts again from the beginning: nothing of the previous one stays. */
export function GroupChooser({ groups, activeId, size }: GroupChooserProps) {
  const { isBusy, problem, run } = useAction(async (id: string) => {
    await access.chooseGroup(id);
    sessionWatch.groupChanged();
    location.replace("/");
  });
  return (
    <div className="flex w-full flex-col gap-3">
      <ProblemText problem={problem} />
      <ul className="flex flex-col gap-2">
        {groups.map(({ id, name }) => {
          const isActive = id === activeId;
          return (
            <li key={id}>
              <Button
                size={size}
                className="w-full justify-start text-left aria-[current=true]:border-brand-ink aria-[current=true]:bg-brand-soft"
                aria-current={isActive ? "true" : undefined}
                aria-disabled={isBusy}
                onClick={() => !isActive && void run(id)}
              >
                {name}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

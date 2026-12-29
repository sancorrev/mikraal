"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ChooseGroup } from "@/components/inside/ChooseGroup";
import { useInside } from "@/components/inside/InsideProvider";
import { useStepNav } from "@/lib/step-nav";

/** 23 · Changing the group from Familia. */
export function ChangeGroup() {
  const { group, groups, groupChosen } = useInside();
  const router = useRouter();
  const nav = useStepNav();
  const nothingToChoose = !group || groups.length < 2;
  useEffect(() => {
    if (nothingToChoose) router.replace("/familia");
  }, [nothingToChoose, router]);
  if (nothingToChoose) return null;
  return (
    <ChooseGroup
      groups={groups}
      changing={{ open: group, onClose: () => nav.leave("/familia") }}
      onChosen={(contexts) => {
        groupChosen(contexts);
        router.replace("/familia");
      }}
    />
  );
}

"use client";

import { useInside } from "@/components/inside/InsideProvider";
import { GroupHome } from "./GroupHome";
import { NoGroupHome } from "./NoGroupHome";

/** 15 A with a group, 26 without one. */
export function Home() {
  const { group } = useInside();
  return group ? <GroupHome group={group} /> : <NoGroupHome />;
}

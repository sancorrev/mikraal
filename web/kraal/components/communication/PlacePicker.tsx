"use client";

import { useRouter } from "next/navigation";
import { COMMUNICATION, NOTICES } from "@/lib/communication/routes";
import { readsNotices, writesOnBoard } from "@/lib/workspace/speaks";
import { FilterSelect } from "../FilterSelect";
import { useFrame } from "../frame/FrameContext";
import { useTexts } from "../Texts";
import { ToolbarDivider } from "../Toolbar";

/** The two places of «Comunicación», in one control. Whoever only has one is already there. */
export function PlacePicker({ at }: { at: "board" | "notices" }) {
  const t = useTexts();
  const router = useRouter();
  const { roles } = useFrame().workspace.person;
  if (!writesOnBoard(roles) || !readsNotices(roles)) return null;
  return (
    <>
      <FilterSelect
        label={t("comms.see")}
        options={[{ id: "board", label: t("board.title") }, { id: "notices", label: t("notices.title") }]}
        value={at}
        onChange={(place) => router.push(place === "board" ? COMMUNICATION : NOTICES)}
      />
      <ToolbarDivider />
    </>
  );
}

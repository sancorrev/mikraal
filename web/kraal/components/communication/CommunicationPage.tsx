"use client";

import { readsNotices, writesOnBoard } from "@/lib/workspace/speaks";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { Forbidden } from "../states/Forbidden";
import { useTexts } from "../Texts";
import { BoardPage } from "./BoardPage";
import { NoticesPage } from "./NoticesPage";

/** The board for whoever writes on it; the rest have only what is sent to their section. */
export function CommunicationPage() {
  const t = useTexts();
  const { roles } = useFrame().workspace.person;
  if (writesOnBoard(roles)) return <BoardPage />;
  if (readsNotices(roles)) return <NoticesPage />;
  return (
    <KraalPage title={t("nav.communication")}>
      <Forbidden />
    </KraalPage>
  );
}

"use client";

import { ROUTES } from "@/lib/navigation/routes";
import type { RequestArea } from "@/lib/requests/areas";
import type { Outcome } from "@/lib/requests/use-queue";
import { DoneNotice } from "../DoneNotice";
import { KraalPage } from "../frame/KraalPage";
import { useTexts } from "../Texts";
import { Toolbar } from "../Toolbar";
import { AreaPicker } from "./AreaPicker";

interface RequestsPageProps {
  area: RequestArea;
  /** What has just been resolved. */
  outcome: Outcome | undefined;
  /** What its list can be narrowed down by, in the same line as the kind of request. */
  filters?: React.ReactNode;
  children: React.ReactNode;
}

/** What each part of «Solicitudes» shares: its title, the way to the others and what has just happened. */
export function RequestsPage({ area, outcome, filters, children }: RequestsPageProps) {
  const t = useTexts();
  return (
    <KraalPage title={t(`area.${area}`)} trail={[{ label: t("nav.applications"), href: ROUTES.applications }]}>
      <Toolbar>
        <AreaPicker />
        {filters}
      </Toolbar>
      <DoneNotice text={outcome?.text} />
      {children}
    </KraalPage>
  );
}

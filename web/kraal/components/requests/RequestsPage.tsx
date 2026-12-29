"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { openAreas, type RequestArea } from "@/lib/requests/areas";
import { isInside } from "@/lib/navigation/destinations";
import { ROUTES } from "@/lib/navigation/routes";
import type { Outcome } from "@/lib/requests/use-queue";
import { DoneNotice } from "../DoneNotice";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { useTexts } from "../Texts";

interface RequestsPageProps {
  area: RequestArea;
  /** What has just been resolved. */
  outcome: Outcome | undefined;
  children: React.ReactNode;
}

/** What each part of «Solicitudes» shares: its title, the way to the others and what has just happened. */
export function RequestsPage({ area, outcome, children }: RequestsPageProps) {
  const t = useTexts();
  return (
    <KraalPage title={t(`area.${area}`)} trail={[{ label: t("nav.applications"), href: ROUTES.applications }]}>
      <AreaTabs />
      <DoneNotice text={outcome?.text} />
      {children}
    </KraalPage>
  );
}

/** Only the parts this person decides, as the server says. With just one, there is nowhere else to go. */
function AreaTabs() {
  const t = useTexts();
  const path = usePathname();
  const { summary } = useFrame();
  const areas = summary.status === "ready" ? openAreas(summary.data) : [];
  if (areas.length < 2) return null;
  return (
    <nav aria-label={t("requests.areas")}>
      <ul className="flex flex-wrap gap-2 tablet:gap-x-1 tablet:gap-y-0 tablet:border-b tablet:border-line">
        {areas.map(({ key, href, count }) => (
          <li key={key}>
            <Link
              href={href}
              prefetch={false}
              aria-current={isInside(path, href) ? "page" : undefined}
              className="inline-flex min-h-control items-center gap-2 rounded-control border border-line-strong bg-surface px-4 py-2 text-small-strong text-ink-soft transition-state hover:text-ink aria-[current=page]:border-brand-ink aria-[current=page]:bg-brand-soft aria-[current=page]:text-ink tablet:-mb-px tablet:rounded-none tablet:border-0 tablet:border-b-2 tablet:border-transparent tablet:bg-transparent tablet:px-2 tablet:py-1 tablet:aria-[current=page]:bg-transparent"
            >
              {t(`area.${key}`)}
              {count !== undefined && (
                <span className="rounded-control bg-muted-strong px-1 text-label text-ink tabular-nums">{count}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

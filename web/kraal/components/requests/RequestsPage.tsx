"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { openAreas, REQUEST_AREAS, type RequestArea } from "@/lib/requests/areas";
import { isInside } from "@/lib/navigation/destinations";
import { ROUTES } from "@/lib/navigation/routes";
import type { Outcome } from "@/lib/requests/use-queue";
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
    <KraalPage title={t(`area.${area}`)} trail={[{ label: t("nav.applications"), href: ROUTES.applications ?? REQUEST_AREAS[area] }]}>
      <div>
        <AreaTabs />
        {/* Always there, so that screen readers notice when it is filled. */}
        <div role="status">
          {outcome && (
            <p className="mt-6 flex items-start gap-3 rounded-card bg-brand-soft p-4">
              <CircleCheck aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
              {outcome.text}
            </p>
          )}
        </div>
      </div>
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
      <ul className="flex flex-wrap gap-2">
        {areas.map(({ key, href, count }) => (
          <li key={key}>
            <Link
              href={href}
              prefetch={false}
              aria-current={isInside(path, href) ? "page" : undefined}
              className="group/tab pressable inline-flex min-h-control items-center gap-2 corner bg-muted px-4 py-2 text-small-strong transition-state hover:bg-muted-strong aria-[current=page]:bg-brand aria-[current=page]:text-on-brand"
            >
              {t(`area.${key}`)}
              {count !== undefined && (
                <span className="text-ink-soft tabular-nums group-aria-[current=page]/tab:text-on-brand">{count}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

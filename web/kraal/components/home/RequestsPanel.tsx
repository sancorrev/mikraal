import { shortDate } from "@mikraal/common/formats";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { openAreas, type OpenArea } from "@/lib/requests/areas";
import { useFrame } from "../frame/FrameContext";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

/** What waits for a decision of this person, by kind and with the way to each one. */
export function RequestsPanel() {
  const t = useTexts();
  const { summary, refreshSummary } = useFrame();
  return (
    <Section level={2} title={t("nav.applications")}>
      <ResourceView resource={summary} onRetry={refreshSummary}>
        {(data) => <Areas areas={openAreas(data)} />}
      </ResourceView>
    </Section>
  );
}

const NUMBER = "tabular-nums max-tablet:pl-4 tablet:text-right";

function Areas({ areas }: { areas: readonly OpenArea[] }) {
  const t = useTexts();
  return (
    <div className="-mx-4 -mb-4 border-t border-line">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="tablet:w-[40%] tablet:pl-4">{t("home.request")}</TableHead>
            <TableHead className={`${NUMBER} tablet:w-[20%]`}>{t("home.toDecide")}</TableHead>
            <TableHead className="tablet:w-[30%] tablet:pl-8">{t("home.oldest")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("table.open")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {areas.map((area) => (
            <Area key={area.key} area={area} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Area({ area: { key, href, count, oldestSince } }: { area: OpenArea }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const name = t(`area.${key}`);
  return (
    <TableRow className="grid grid-cols-2 py-2 tablet:table-row tablet:py-0">
      <TableCell className="col-span-2 pr-12 pl-4 text-strong tablet:pr-3">{name}</TableCell>
      <TableCell label={t("home.toDecide")} className={NUMBER}>
        {count === undefined ? (
          <span className="text-small text-attention-ink">{t("home.notCounted")}</span>
        ) : (
          <span className={count ? "text-strong" : "text-ink-soft"}>{count}</span>
        )}
      </TableCell>
      <TableCell label={t("home.oldest")} className="text-ink-soft tablet:pl-8">
        {oldestSince ? shortDate(oldestSince, timeZone, locale) : "–"}
      </TableCell>
      {/* On a phone the whole row is the link. */}
      <TableCell className="static p-0 tablet:px-2 tablet:py-0">
        <Link
          href={href}
          prefetch={false}
          aria-label={`${t("table.open")} ${name}`}
          className="absolute inset-0 flex items-start justify-end rounded-control p-4 text-ink-soft transition-state focus-visible:-outline-offset-2 tablet:static tablet:ml-auto tablet:size-control tablet:items-center tablet:justify-center tablet:p-0 tablet:hover:bg-muted tablet:hover:text-ink"
        >
          <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
        </Link>
      </TableCell>
    </TableRow>
  );
}

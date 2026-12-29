import { shortDate } from "@mikraal/common/formats";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useFrame } from "@/components/frame/FrameContext";
import { Section } from "@/components/Section";
import { LoadingState } from "@/components/states/LoadingState";
import { useTexts, useTextsLocale } from "@/components/Texts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { areaKey, errorKey } from "@/lib/i18n";
import { openAreas } from "@/lib/requests/areas";
import type { Summary } from "@/lib/workspace/types";
import type { Board } from "./board";
import { TEXTS } from "./texts";

/** Each kind of request by the state it is in. What waits comes from the server; how the others ended is invented. */
export function Requests({ settled }: { settled: NonNullable<Board["settled"]> }) {
  const t = useTexts();
  const { summary } = useFrame();
  return (
    <Section level={2} title={TEXTS.requests}>
      {summary.status === "loading" && <LoadingState />}
      {summary.status === "failed" && <p>{t(errorKey(summary.problem))}</p>}
      {summary.status === "ready" && <ByState summary={summary.data} settled={settled} />}
    </Section>
  );
}

const NUMBER = "tabular-nums max-tablet:pl-4 tablet:text-right";

function ByState({ summary, settled }: { summary: Summary; settled: NonNullable<Board["settled"]> }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const areas = openAreas(summary);
  // The waiting list is a state of the applications, not another kind of request.
  const waitlisted = areas.find(({ key }) => key === "waitlist");
  return (
    <div role="region" aria-label={TEXTS.requests} tabIndex={0} className="-mx-4 -mb-4 overflow-x-auto border-t border-line">
      <Table className="tablet:min-w-[44rem]">
        <TableHeader>
          <TableRow>
            <TableHead className="tablet:w-[24%] tablet:pl-4">{TEXTS.request}</TableHead>
            <TableHead className={`${NUMBER} tablet:w-[16%]`}>{TEXTS.unanswered}</TableHead>
            <TableHead className="tablet:w-[18%] tablet:pl-6">{TEXTS.oldest}</TableHead>
            <TableHead className={NUMBER}>{TEXTS.waitlist}</TableHead>
            <TableHead className={NUMBER}>{TEXTS.accepted}</TableHead>
            <TableHead className={NUMBER}>{TEXTS.rejected}</TableHead>
            <TableHead className="tablet:w-14">
              <span className="sr-only">{t("table.open")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {areas
            .filter(({ key }) => key !== "waitlist")
            .map(({ key, href, count }) => {
              const oldest = summary.areas.find((one) => one.key === key)?.oldestSince;
              const name = t(areaKey(key));
              return (
                <TableRow key={key} className="grid grid-cols-2 py-2 tablet:table-row tablet:py-0">
                  <TableCell className="col-span-2 pr-12 pl-4 text-strong tablet:pr-3">{name}</TableCell>
                  <TableCell label={TEXTS.unanswered} className={NUMBER}>
                    {count === undefined ? <span className="text-small text-attention-ink">{TEXTS.notCounted}</span> : <span className={count ? "text-strong" : "text-ink-soft"}>{count}</span>}
                  </TableCell>
                  <TableCell label={TEXTS.oldest} className="text-ink-soft max-tablet:pl-4 tablet:pl-6">
                    {oldest ? shortDate(oldest, timeZone, locale) : "–"}
                  </TableCell>
                  <TableCell label={TEXTS.waitlist} className={NUMBER}>
                    {key === "enrollments" && waitlisted?.count !== undefined ? waitlisted.count : <span className="text-ink-soft">–</span>}
                  </TableCell>
                  <TableCell label={TEXTS.accepted} className={NUMBER}>{settled[key]?.accepted ?? "–"}</TableCell>
                  <TableCell label={TEXTS.rejected} className={NUMBER}>{settled[key]?.rejected ?? "–"}</TableCell>
                  <TableCell className="absolute top-0 right-1 p-0 tablet:static tablet:px-2 tablet:py-0">
                    <Link
                      href={href}
                      prefetch={false}
                      aria-label={`${t("table.open")} ${name}`}
                      className="flex size-control items-center justify-center rounded-control text-ink-soft transition-state hover:bg-muted hover:text-ink"
                    >
                      <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
                    </Link>
                  </TableCell>
                </TableRow>
              );
            })}
        </TableBody>
      </Table>
    </div>
  );
}

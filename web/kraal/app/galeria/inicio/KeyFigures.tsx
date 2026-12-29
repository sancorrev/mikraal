import { money, shortDate } from "@mikraal/common/formats";
import Link from "next/link";
import { BrandPanel } from "@/components/BrandPanel";
import { useFrame } from "@/components/frame/FrameContext";
import { QuietMosaic } from "@/components/mosaic/QuietMosaic";
import { useTexts, useTextsLocale } from "@/components/Texts";
import { errorKey } from "@/lib/i18n";
import { ROUTES } from "@/lib/navigation/routes";
import { openAreas, waitingRequests } from "@/lib/requests/areas";
import type { Board, Fees } from "./board";
import { TEXTS } from "./texts";

const dueOf = ({ overdue, toReview, onTime }: Fees) => overdue.amount + toReview.amount + onTime.amount;

/** How the group is, at a glance: the one purple block of the screen. */
export function KeyFigures({ board }: { board: Board }) {
  const locale = useTextsLocale();
  const { destinations, workspace } = useFrame();
  const { group, person } = workspace;
  const rosterHref = destinations.find(({ id }) => id === "roster")?.href;
  const { members, documented, fees, places, section } = board;
  return (
    <BrandPanel ornament={<QuietMosaic className="absolute top-0 right-0 size-[5rem] @min-[44rem]:h-full @min-[44rem]:w-[min(20rem,28%)]" />}>
      <div className="flex flex-col gap-4 @min-[44rem]:pr-[min(20rem,28%)]">
        <div className="pr-[25%] @min-[44rem]:pr-0">
          <p className="text-heading tablet:text-title">{TEXTS.hello(greeted(person.name))}</p>
          <p>{TEXTS.howIs(section ? `${section}, ${group.name}` : group.name, group.round)}</p>
        </div>
        {/* Every figure draws the line before it, and the first of each row falls out of the panel. */}
        <dl className="-ml-4 grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-y-3 overflow-hidden">
          <Figure label={TEXTS.members} value={members} note={section ?? (places && TEXTS.membersIn(places.length))} href={rosterHref} />
          <Waiting />
          <Figure label={TEXTS.documented} value={TEXTS.outOf(documented, members)} note={TEXTS.undocumented(members - documented)} href={rosterHref} />
          {fees && <Figure label={TEXTS.due} value={money(dueOf(fees), locale)} note={TEXTS.overdueOf(money(fees.overdue.amount, locale))} />}
        </dl>
      </div>
    </BrandPanel>
  );
}

/** Enough for the proposal. The server gives the name apart from the surnames, and that is the one to use. */
const greeted = (fullName: string) => fullName.split(" ")[0] ?? fullName;

/** These are the real ones. Nobody who decides nothing sees a zero that says nothing. */
function Waiting() {
  const t = useTexts();
  const locale = useTextsLocale();
  const { summary, workspace } = useFrame();
  if (summary.status === "failed") return <Figure label={TEXTS.waiting} value="–" note={t(errorKey(summary.problem))} />;
  if (summary.status === "loading") return <Figure label={TEXTS.waiting} value="…" note={t("common.loading")} />;
  if (openAreas(summary.data).length === 0) return null;
  const [oldest] = summary.data.areas.flatMap(({ oldestSince }) => oldestSince ?? []).sort();
  return (
    <Figure
      label={TEXTS.waiting}
      value={waitingRequests(summary) ?? 0}
      note={oldest ? TEXTS.oldestOf(shortDate(oldest, workspace.group.timeZone, locale)) : TEXTS.waitingNone}
      href={ROUTES.applications}
    />
  );
}

interface FigureProps {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  /** Where it is seen one by one. */
  href?: string;
}

function Figure({ label, value, note, href }: FigureProps) {
  return (
    <div className="relative -ml-px flex flex-col border-l border-on-brand/25 pr-1 pl-4">
      <dt className="text-label">
        {href ? (
          <Link href={href} className="underline-offset-2 after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-on-brand">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="text-heading whitespace-nowrap tablet:text-title">{value}</dd>
      {note && <dd className="text-small">{note}</dd>}
    </div>
  );
}

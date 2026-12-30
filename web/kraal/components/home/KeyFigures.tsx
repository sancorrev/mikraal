import { shortDate } from "@mikraal/common/formats";
import Link from "next/link";
import { errorKey } from "@/lib/i18n";
import { ROUTES } from "@/lib/navigation/routes";
import { oldestWaiting, openAreas } from "@/lib/requests/areas";
import type { Resource } from "@/lib/resource";
import { membersIn } from "@/lib/settings/places";
import type { GroupSettings } from "@/lib/settings/types";
import type { Summary } from "@/lib/workspace/types";
import { BrandPanel } from "../BrandPanel";
import { useFrame } from "../frame/FrameContext";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { useTexts, useTextsLocale } from "../Texts";

interface KeyFiguresProps {
  /** Missing for whoever the server does not give them to. */
  places?: Resource<GroupSettings>;
}

/** Who is working and how the group is: the one purple block of the screen. */
export function KeyFigures({ places }: KeyFiguresProps) {
  const t = useTexts();
  const { workspace, summary } = useFrame();
  const { group, person } = workspace;
  return (
    <BrandPanel ornament={<QuietMosaic className="absolute top-0 right-0 aspect-square w-[min(5rem,24%)] @min-[44rem]:aspect-auto @min-[44rem]:h-full @min-[44rem]:w-[min(20rem,28%)]" />}>
      <div className="flex flex-col gap-4 @min-[44rem]:pr-[min(20rem,28%)]">
        <div className="pr-[25%] @min-[44rem]:pr-0">
          <p className="text-heading tablet:text-title">{person.givenName ? t("home.hello.name", { name: person.givenName }) : t("home.hello")}</p>
          <p>{group.round ? t("home.howIs.round", { group: group.name, round: group.round }) : t("home.howIs", { group: group.name })}</p>
        </div>
        {/* Every figure draws the line before it, and the first of each row falls out of the panel. */}
        <ul className="-ml-4 grid grid-cols-[repeat(auto-fit,minmax(min(11rem,100%),1fr))] gap-y-3 overflow-hidden">
          <Figure label={t("home.waiting")} href={ROUTES.applications} resource={summary} read={useWaiting()} />
          {places && <Figure label={t("home.members")} href={ROUTES.roster} resource={places} read={useMembers()} />}
        </ul>
      </div>
    </BrandPanel>
  );
}

interface Reading {
  value: number | typeof UNKNOWN;
  note: string;
}
const UNKNOWN = "–";

/** Nothing counts as answered while there is something that could not be counted. */
function useWaiting() {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  return (summary: Summary): Reading => {
    const areas = openAreas(summary);
    const count = areas.reduce((sum, area) => sum + (area.count ?? 0), 0);
    if (areas.some((area) => area.count === undefined)) return { value: count || UNKNOWN, note: t("bell.incomplete") };
    const oldest = oldestWaiting(areas);
    return { value: count, note: oldest ? t("home.waiting.since", { date: shortDate(oldest, timeZone, locale) }) : t("home.waiting.none") };
  };
}

function useMembers() {
  const t = useTexts();
  return (places: GroupSettings): Reading => {
    const count = places.sections.length;
    return { value: membersIn(places), note: count === 1 ? t("home.members.section") : t("home.members.sections", { count }) };
  };
}

interface FigureProps<T> {
  label: string;
  /** Where it is seen one by one. */
  href: string;
  resource: Resource<T>;
  read: (data: T) => Reading;
}

/** A number and what has to be known of it. One that is not known yet is never a zero. */
function Figure<T>({ label, href, resource, read }: FigureProps<T>) {
  const t = useTexts();
  const { value, note } =
    resource.status === "ready"
      ? read(resource.data)
      : { value: UNKNOWN, note: resource.status === "loading" ? t("common.loading") : t(errorKey(resource.problem)) };
  return (
    <li className="-ml-px border-l border-on-brand/25">
      <Link href={href} className="group/figure flex h-full flex-col rounded-control pr-1 pl-4 focus-visible:-outline-offset-3">
        <span className="text-label underline-offset-2 group-hover/figure:underline">{label}</span>
        <span className="text-heading whitespace-nowrap tabular-nums tablet:text-title">{value}</span>
        <span className="text-small">{note}</span>
      </Link>
    </li>
  );
}

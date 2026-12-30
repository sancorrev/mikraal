import { shortDay, daysOf } from "@/lib/activities/days";
import { howFullFirst, howItGoes, isOver, kindOf, placed } from "@/lib/activities/describe";
import { activityHref, editActivityHref } from "@/lib/activities/routes";
import type { Activity } from "@/lib/activities/types";
import type { Locale, Translate } from "@/lib/i18n";
import { DataTable, type Column, type RowInBrief } from "../DataTable";
import { Meter } from "../Meter";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { DateCell, DateLeaf } from "./DateMark";

interface ActivityTableProps {
  rows: readonly Activity[];
  today: string;
  empty: React.ReactNode;
}

/** The activities by date. A draft opens where it is written; the rest, where it is seen who goes. */
export function ActivityTable({ rows, today, empty }: ActivityTableProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const count = rows.length === 1 ? t("activities.one") : t("activities.count", { count: rows.length });
  return (
    <>
      <p role="status" className="sr-only">{count}</p>
      <DataTable
        label={t("activities.list")}
        rows={rows}
        columns={columns(t, locale, today)}
        rowId={({ id }) => id}
        rowName={({ title }) => title}
        rowHref={({ id, status }) => (status === "draft" ? editActivityHref(id) : activityHref(id))}
        inBrief={(activity) => inBrief(t, locale, today, activity)}
        footer={count}
        empty={empty}
      />
    </>
  );
}

/** Until when they can sign up, while it matters. */
const deadline = ({ status, signUp, ...activity }: Activity, today: string) => (status === "published" && !isOver(activity, today) ? signUp?.until : undefined);

/** On a phone, only what it has: one without sign-up is its day, its name and who it is for. */
function inBrief(t: Translate, locale: Locale, today: string, activity: Activity): RowInBrief {
  const { dates, status, signUp, signups } = activity;
  const days = daysOf(dates);
  const until = deadline(activity, today);
  const state = howItGoes(t, activity, today);
  return {
    lead: <DateLeaf dates={dates} />,
    aside: days > 1 ? t("activities.days", { count: days }) : undefined,
    details: [
      { text: kindOf(t, activity, locale) },
      ...(signups && status === "published" ? [{ text: howFullFirst(t, signups, signUp?.places, locale) }] : []),
      ...(until ? [{ text: t("activities.until.day", { date: shortDay(until, locale) }) }] : []),
    ],
    statuses: state ? [state] : [],
  };
}

function Nothing() {
  const t = useTexts();
  return (
    <span className="text-ink-soft">
      <span aria-hidden="true">–</span>
      <span className="sr-only">{t("activities.nothing")}</span>
    </span>
  );
}

function PlacesCell({ activity: { status, signUp, signups } }: { activity: Activity }) {
  const t = useTexts();
  if (status === "cancelled") return <Nothing />;
  if (!signUp) return <span className="text-ink-soft">{t("activities.noSignUp")}</span>;
  if (!signups) return <Nothing />;
  const { places } = signUp;
  return (
    <span className="flex max-w-48 flex-col gap-1 py-1">
      <span className="flex flex-wrap justify-between gap-x-3 tabular-nums">
        <span>{places === undefined ? placed(signups) : t("activities.taken", { taken: placed(signups), places })}</span>
        {signups.waiting > 0 && <span className="text-ink-soft">{t("activities.waiting", { count: signups.waiting })}</span>}
      </span>
      {places !== undefined && <Meter value={placed(signups)} max={places} />}
    </span>
  );
}

const columns = (t: Translate, locale: Locale, today: string): Column<Activity>[] => [
  { id: "date", header: t("activities.date"), width: 8, cell: ({ dates }) => <DateCell dates={dates} /> },
  {
    id: "activity",
    header: t("activities.activity"),
    width: 16,
    cell: (activity) => (
      <>
        <span className="block text-strong">{activity.title}</span>
        <span className="block text-small text-ink-soft">{kindOf(t, activity, locale)}</span>
      </>
    ),
  },
  {
    id: "until",
    header: t("activities.until"),
    width: 8,
    cell: (activity) => {
      const until = deadline(activity, today);
      return until ? t("activities.until.day", { date: shortDay(until, locale) }) : <Nothing />;
    },
  },
  { id: "places", header: t("activities.places"), width: 11, cell: (activity) => <PlacesCell activity={activity} /> },
  {
    id: "state",
    header: t("activities.howItGoes"),
    width: 11,
    cell: (activity) => {
      const state = howItGoes(t, activity, today);
      return state ? <StatusChip {...state} /> : <Nothing />;
    },
  },
];

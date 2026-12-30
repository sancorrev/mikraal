import { Search, UsersRound } from "lucide-react";
import { useState } from "react";
import { dayOf, shortDay } from "@/lib/activities/days";
import { lacksSignature, placed, withPlace } from "@/lib/activities/describe";
import type { Signup, Signups } from "@/lib/activities/types";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import type { Locale, Translate } from "@/lib/i18n";
import { ROUTES } from "@/lib/navigation/routes";
import { isNamed } from "@/lib/roster/search";
import { ChoiceFilter } from "../ChoiceFilter";
import { DataTable, type Column, type RowInBrief } from "../DataTable";
import { FilterToggle } from "../FilterToggle";
import { useFrame } from "../frame/FrameContext";
import { SearchField } from "../SearchField";
import { StateMessage } from "../states/StateMessage";
import { StatusChip, type Status } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Avatar } from "../ui/avatar";
import { Card } from "../ui/card";

/** Who has a place, first whoever lacks something. Nothing about health: that goes apart, for whoever can open it. */
export function SignupsTable({ signups: { signups, summary } }: { signups: Signups }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [isOnlyUnsigned, setIsOnlyUnsigned] = useState(false);
  const [section, setSection] = useState(EVERY);
  const [written, setWritten] = useState("");
  const going = withPlace(signups);
  const sections = choicesOf(going.map((one) => one.section));
  const chosen = inUse(section, sections);
  const shown = going.filter((one) => (chosen === EVERY || one.section?.id === chosen) && (!isOnlyUnsigned || lacksSignature(one)) && isNamed(one.member, written));
  const unsigned = going.filter(lacksSignature).length;
  const count = shown.length === 1 ? t("roster.one") : t("roster.count", { count: shown.length });
  // The server only gives the ones this person sees, and the totals of everybody.
  const isPart = going.length < placed(summary);
  const nobody = isPart ? "emptyPart" : "empty";

  return (
    <div className="flex flex-col gap-4 compact:gap-3">
      {going.length > 0 && (
        <Toolbar>
          <SearchField label={t("roster.search")} value={written} onChange={setWritten} className="compact:w-sidebar-width" />
          <ChoiceFilter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={chosen} onChange={setSection} />
          {(unsigned > 0 || isOnlyUnsigned) && (
            <FilterToggle label={t("activities.signups.unsigned")} count={unsigned} isOn={isOnlyUnsigned} onChange={setIsOnlyUnsigned} />
          )}
        </Toolbar>
      )}
      <p role="status" className="sr-only">{count}</p>
      <DataTable
        label={t("activities.signups")}
        rows={shown}
        columns={columns(t, locale, timeZone)}
        rowId={({ id }) => id}
        rowName={fullName}
        rowHref={({ member }) => `${ROUTES.roster}/${member.id}`}
        inBrief={(signup) => inBrief(t, signup)}
        footer={isPart ? t("activities.signups.part", { count, sections: new Intl.ListFormat(locale).format(sections.map(({ name }) => name)) }) : count}
        empty={
          <Card>
            {going.length > 0 ? (
              <StateMessage icon={Search} title={t("activities.signups.none.title")} text={t("activities.signups.none.text")} />
            ) : (
              <StateMessage icon={UsersRound} title={t(`activities.signups.${nobody}.title`)} text={t(`activities.signups.${nobody}.text`)} />
            )}
          </Card>
        }
      />
    </div>
  );
}

const fullName = ({ member: { name, surnames } }: Signup) => `${name} ${surnames}`;

const signature = (t: Translate, { authorization }: Signup): Status | undefined =>
  authorization && { kind: authorization === "signed" ? "done" : "action", label: t(`activities.authorization.${authorization}`) };

/** On a phone, as in the roster (S421). */
function inBrief(t: Translate, signup: Signup): RowInBrief {
  const state = signature(t, signup);
  return {
    lead: <Avatar name={fullName(signup)} />,
    aside: signup.section?.name ?? t("roster.noSection"),
    details: signup.origin === "kraal" ? [{ text: t("activities.signups.byKraal.whole") }] : [],
    statuses: state ? [state] : [],
  };
}

const columns = (t: Translate, locale: Locale, timeZone: string): Column<Signup>[] => [
  {
    id: "member",
    header: t("roster.member"),
    width: 14,
    cell: (signup) => (
      <span className="flex items-center gap-3 compact:gap-2">
        <Avatar name={fullName(signup)} />
        <span className="text-strong">{fullName(signup)}</span>
      </span>
    ),
  },
  { id: "section", header: t("requests.section"), width: 7, cell: ({ section }) => section?.name ?? t("roster.noSection") },
  {
    id: "authorization",
    header: t("activities.signups.authorization"),
    width: 12,
    cell: (signup) => {
      const state = signature(t, signup);
      return state && <StatusChip {...state} />;
    },
  },
  {
    id: "on",
    header: t("activities.signups.on"),
    width: 13,
    cell: ({ requestedAt, origin }) => (
      <>
        {shortDay(dayOf(requestedAt, timeZone), locale)}
        {origin === "kraal" && <span className="text-ink-soft">{t("activities.signups.byKraal")}</span>}
      </>
    ),
  },
];

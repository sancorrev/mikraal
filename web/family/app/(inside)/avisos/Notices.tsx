"use client";

import { useEffect, useState } from "react";
import { HowWeTellRow } from "@/components/inside/HowWeTellRow";
import { type InsideGroup, useInside } from "@/components/inside/InsideProvider";
import { HomeLoading } from "@/components/inside/loading";
import { PersonSelector } from "@/components/inside/PersonSelector";
import { AreaFailed, GroupMark, Section, Title, WithBar, Zone } from "@/components/inside/pieces";
import { LoadFailed, Staleness } from "@/components/inside/states";
import { useUnread } from "@/components/inside/Unread";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Button } from "@/components/ui";
import { shortName } from "@/lib/groups/names";
import { unreadText } from "@/lib/notices/describe";
import { type Everything, everything } from "@/lib/notices/load";
import { joinNames } from "@/lib/people";
import { everybody, type Whose } from "@/lib/whose";
import { BoardList } from "./BoardList";
import { SectionNotices } from "./SectionNotices";
import u from "@/components/inside/inside.module.css";
import s from "./notices.module.css";

/** 33 · Avisos: what is pinned on the board and, below, what the kraal of each section wrote. */
export function Notices() {
  const { group } = useInside();
  return group ? <InGroup group={group} /> : <NoGroup />;
}

function NoGroup() {
  const t = useT();
  return (
    <WithBar>
      <Zone feather="pending" closed className={s.top}>
        <GroupMark />
        <Title as="h1" size={44}>{t("notices.title")}</Title>
      </Zone>
      <div className={[u.margin, s.body].join(" ")}><p>{t("notices.noGroup")}</p><HowWeTellRow /></div>
    </WithBar>
  );
}

const total = ({ board, notices }: Everything) => (board && notices ? board.unread + notices.unread : undefined);
const isEmpty = ({ board, notices }: Everything) => Boolean(board && notices) && board!.pinned.length + board!.earlier.length + notices!.notices.length === 0;

function InGroup({ group }: { group: InsideGroup }) {
  const t = useT();
  const { know } = useUnread();
  const [chosen, setChosen] = useState<string>();
  const people = useLoaded("people", everybody);
  const { data, at, error, loading, reload } = useLoaded(chosen ?? "all", () => everything(chosen), { watch: true });
  const count = data && total(data);
  const ofEverybody = data && !data.person ? count : undefined;
  useEffect(() => {
    if (ofEverybody !== undefined) know(ofEverybody);
  }, [ofEverybody, know]);

  if (!data) {
    return <WithBar busy={loading}>{error === undefined || loading ? <HomeLoading group={group.name} /> : <LoadFailed error={error} retry={reload} />}</WithBar>;
  }
  const receivers = people.data?.filter((p) => p.myRights.includes("notices")) ?? [];
  const person = receivers.find((p) => p.id === chosen);
  // What there is belongs to another choice and the new one did not load: it is not shown under the wrong name.
  const another = data.person !== chosen && error !== undefined && !loading;
  const nobody = people.data && receivers.length === 0;
  return (
    <WithBar busy={loading}>
      <Zone feather="pending" closed className={s.top}>
        <GroupMark name={shortName(group.name)} />
        <div className={s.titles}>
          <Title as="h1" size={44}>{t("notices.title")}</Title>
          {!another && !nobody && count !== undefined && <p className={s.count} role="status">{isEmpty(data) && !data.person ? t("notices.none") : unreadText(t, count)}</p>}
        </div>
        {receivers.length > 1 && (!isEmpty(data) || Boolean(chosen)) && <PersonSelector people={receivers} person={chosen} onPerson={setChosen} />}
      </Zone>
      {another ? <LoadFailed error={error} retry={reload} /> : (
        <div className={[u.margin, s.body].join(" ")}>
          <Staleness at={at} error={error} />
          {nobody ? <NotYours /> : isEmpty(data) ? <Nothing group={group} receivers={receivers} person={person} onAll={() => setChosen(undefined)} /> : <Lists key={data.person ?? "all"} data={data} loading={loading} reload={reload} />}
          {!data.person && <HowWeTellRow />}
        </div>
      )}
    </WithBar>
  );
}

function Lists({ data: { person, board, notices }, loading, reload }: { data: Everything; loading: boolean; reload: () => void }) {
  const t = useT();
  const failed = (area: "board" | "notices") => (
    <AreaFailed title={t("home.areaFailed", { area: t(`notices.area.${area}`) })} retry={reload} busy={loading} />
  );
  return (
    <>
      {board ? <BoardList board={board} person={person} /> : failed("board")}
      {notices ? <SectionNotices notices={notices} person={person} /> : failed("notices")}
    </>
  );
}

function NotYours() {
  const t = useT();
  return <Section title={t("notices.notYours")}><p>{t("notices.notYoursHelp")}</p></Section>;
}

/** Nothing yet, or nothing for the person chosen. */
function Nothing({ group, receivers, person, onAll }: { group: InsideGroup; receivers: readonly Whose[]; person?: Whose; onAll: () => void }) {
  const t = useT();
  const locale = useLocale();
  if (person) {
    return (
      <div className={s.nothing}>
        <Title as="h2" size={27}>{person.isMe ? t("notices.nothingForMe") : t("notices.nothingFor", { name: person.name })}</Title>
        {person.section && <p>{t("notices.nothingForHelp", { section: person.section.name })}</p>}
        <Button kind="quiet" arrow onClick={onAll}>{t("notices.seeAll")}</Button>
      </div>
    );
  }
  const sections = [...new Set(receivers.flatMap((p) => p.section?.name ?? []))];
  const name = shortName(group.name);
  return <p>{sections.length > 0 ? t("notices.willBe", { group: name, sections: joinNames(locale, sections) }) : t("notices.willBeGroup", { group: name })}</p>;
}

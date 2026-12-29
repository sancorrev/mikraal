"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useInside } from "@/components/inside/InsideProvider";
import { Title, Zone } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink } from "@/components/ui";
import { dayMonth } from "@/lib/dates";
import { goingHome } from "@/lib/notifications/after-sending";
import { shortName } from "@/lib/groups/names";
import { byActor, inReviewOf, isOnlyMe, laterOf, laterText, namesOf, unansweredOf } from "@/lib/renewal/describe";
import { STEP_PLACE } from "@/lib/renewal/places";
import { useRenewal } from "./RenewalProvider";
import { IconLine } from "./resumen/Summary";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import f from "./finished.module.css";
import s from "./renewal.module.css";

/** 32 · Finished: who continues, what the group still has to look at and what is left for later. And who does not continue. */
export function Finished() {
  const t = useT();
  const locale = useLocale();
  const { group, account } = useInside();
  const router = useRouter();
  const { renewal, records } = useRenewal();
  const title = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus();
  }, []);
  const mine = renewal.members.filter((m) => m.canAct);
  const onlyMe = isOnlyMe(renewal.members);
  const stay = mine.filter((m) => m.status === "completed");
  const leave = mine.filter((m) => m.status === "not_continuing");
  const canChange = renewal.open && leave.some((m) => !m.withdrawn);
  const several = stay.length > 1;
  const list = namesOf(locale, stay);
  const leaving = onlyMe ? t("renewal.left.me") : t(leave.length > 1 ? "renewal.left.many" : "renewal.left.one", { list: namesOf(locale, leave) });
  const heading = stay.length === 0 ? leaving : onlyMe ? t("renewal.finished.me", { section: stay[0]!.to.name }) : t(several ? "renewal.finished.many" : "renewal.finished.one", { list });
  const others = byActor(stay, (m) => m.completedBy).filter((g) => !g.by.isMe);
  const inReview = stay.flatMap((m) => inReviewOf(t, locale, m, records[m.member.id]).map((what) => (onlyMe ? what : t("renewal.new.of", { what, name: m.member.name }))));
  const later = stay.flatMap((m) => laterOf(records[m.member.id]).map((d) => laterText(t, locale, d, onlyMe ? undefined : m.member.name)));
  const unanswered = stay.flatMap((m) => unansweredOf(m).map((what) => (onlyMe ? what : t("renewal.new.of", { what, name: m.member.name }))));
  const leaveHelp = leave.every((m) => m.withdrawn)
    ? [t(onlyMe ? "renewal.withdrawnMe" : "renewal.withdrawn")]
    : canChange ? [t("renewal.leaves")] : [t("renewal.left.help"), t("renewal.left.closed")];
  return (
    <main className={u.page}>
      <Zone feather="signed" className={s.finishedTop}>
        <div className={s.bottomText}>
          <p className={b.semibold}>{[group && shortName(group.name), renewal.roundName].filter(Boolean).join(" · ")}</p>
          <Title as="h1" size={52} ref={title} focusable>{heading}</Title>
          {stay.length > 0 && <p className={s.strong}>{others.length > 0 ? others.map((g) => t("renewal.finished.by", { name: g.by.name, date: dayMonth(locale, g.by.at) })).join(" ") : t("renewal.finished.help")}</p>}
        </div>
      </Zone>
      <div className={[u.sheet, s.indexSheet].join(" ")}>
        {stay.length === 0 ? (
          leaveHelp.map((x) => <p key={x}>{x}</p>)
        ) : (
          <ul className={s.lines} style={{ gap: 16 }}>
            {inReview.length > 0 && <IconLine icon="clock" title={t("renewal.inReview")} details={inReview.map((what, i) => (i === inReview.length - 1 ? t("renewal.noWait", { what }) : what))} />}
            {later.length > 0 && <IconLine icon="document" title={t("renewal.laterTitle")} details={later} />}
            {unanswered.length > 0 && <IconLine icon="attention" title={t("renewal.unanswered")} details={unanswered} />}
            {leave.length > 0 && <IconLine icon="signOut" title={leaving} details={leaveHelp} />}
          </ul>
        )}
      </div>
      <div className={f.foot}>
        <ButtonLink href="/inicio" center onClick={(e) => goingHome(e, account.id, router.push)}>{t("renewal.goHome")}</ButtonLink>
        {canChange && <ButtonLink href={STEP_PLACE.decision} kind="quiet" center>{t("renewal.left.button")}</ButtonLink>}
      </div>
    </main>
  );
}

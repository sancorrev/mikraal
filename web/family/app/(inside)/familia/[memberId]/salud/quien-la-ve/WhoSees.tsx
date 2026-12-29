"use client";

import type { ReactNode } from "react";
import { HealthGate, HealthMissing } from "@/components/inside/health/HealthGate";
import { Title, WithBar } from "@/components/inside/pieces";
import { Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Icon, SquareLink, type IconName } from "@/components/ui";
import { dateAndTime } from "@/lib/dates";
import { healthApi } from "@/lib/health/client";
import { positionKey, sectionWords } from "@/lib/health/describe";
import type { HealthAccess } from "@/lib/health/types";
import { fullName } from "@/lib/people";
import type { Whose } from "@/lib/whose";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";
import f from "../../../family.module.css";

/** 29 · Who sees the record, and who in the group has opened it. */
export function WhoSeesScreen({ place }: { place: string }) {
  const back = `/familia/${place}/salud`;
  return <HealthGate place={place} back={back}>{(whose) => <Loaded whose={whose} back={back} />}</HealthGate>;
}

function Loaded({ whose, back }: { whose: Whose; back: string }) {
  const t = useT();
  const loaded = useLoaded(whose.place, () => healthApi.accesses(whose.place), { watch: true, forget: true });
  const { data } = loaded;
  if (!data) return <HealthMissing whose={whose} back={back} loaded={loaded} />;
  const { reviewer } = sectionWords(t, whose.section?.name);
  return (
    <WithBar>
      <div className={[u.margin, u.screen, u.apart].join(" ")}>
        <div className={u.screenTop}>
          <SquareLink href={back} label={t("common.back")} />
          <p className={s.who}>{whose.isMe ? t("health.ofMe") : t("health.of", { name: whose.name })}</p>
        </div>
        <Title as="h1" size={44}>{t("health.accesses.title")}</Title>
        <ul className={s.lines}>
          <Line icon="check" strong={t("health.accesses.inGroup")}>{t("health.accesses.inGroupWho", { section: reviewer })}</Line>
          <Line icon="check" strong={t("health.accesses.inFamily")}>{whose.isMe ? t("health.accesses.inFamilyWhoMe") : t("health.accesses.inFamilyWho", { name: whose.name })}</Line>
          <Line icon="close" strong={t("health.accesses.not")}>{t("health.accesses.notWho")}</Line>
        </ul>
        <section className={s.section}>
          <Title as="h2" size={27}>{t("health.accesses.opened")}</Title>
          <Staleness at={loaded.at} error={loaded.error} />
          {data.length > 0 ? (
            <>
              <p className={u.help17}>{t("health.accesses.openedHelp")}</p>
              <ul className={s.lines}>{data.map((a, i) => <Access key={i} access={a} />)}</ul>
            </>
          ) : (
            <>
              <p>{t("health.accesses.nobody")}</p>
              <p className={u.help17}>{t("health.accesses.nobodyHelp")}</p>
            </>
          )}
        </section>
      </div>
    </WithBar>
  );
}

const Line = ({ icon, strong, children }: { icon: IconName; strong: string; children: ReactNode }) => (
  <li className={s.line}><Icon name={icon} /><span><strong className={s.semibold}>{strong}</strong> {children}</span></li>
);

function Access({ access: a }: { access: HealthAccess }) {
  const t = useT();
  const locale = useLocale();
  return (
    <li className={f.event}>
      <div className={f.eventLine}>
        <span className={s.semibold}>{fullName(a)}</span>
        <span className={u.rowDetail}>{dateAndTime(locale, a.at)}</span>
      </div>
      <p className={u.rowDetail}>{t(positionKey(a))}</p>
    </li>
  );
}

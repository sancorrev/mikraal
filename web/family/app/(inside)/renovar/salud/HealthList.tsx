"use client";

import { Initial, Row, Tick, Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { isOnlyMe, reviewedText } from "@/lib/renewal/describe";
import { placeOf } from "@/lib/renewal/load";
import { STEP_PLACE } from "@/lib/renewal/places";
import { continuing } from "@/lib/renewal/steps";
import { useRenewal } from "../RenewalProvider";
import { NextButton, StepScreen } from "../StepScreen";
import { useSaving } from "../useSaving";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "../renewal.module.css";

/** 32 · Each health record is opened and answered inside. Here it only says who looked at it, never whether it changed. */
export function HealthList() {
  const t = useT();
  const { renewal } = useRenewal();
  const saving = useSaving();
  const people = continuing(renewal.members);
  const onlyMe = isOnlyMe(renewal.members);
  const left = people.filter((m) => m.canAnswerHealth && !m.steps.health).length;
  return (
    <StepScreen
      step="health"
      saving={saving}
      actions={<NextButton saving={saving} label={t("renewal.next")} missing={left === 0 ? undefined : t(left === 1 ? "renewal.health.leftOne" : "renewal.health.leftMany", { count: left })} onClick={() => void saving.send([])} />}
    >
      <div className={b.heading}>
        <Title as="h1" size={44}>{t(onlyMe ? "renewal.healthMe" : "renewal.health")}</Title>
        <p className={u.help17}>{t("renewal.health.help")}</p>
      </div>
      <ul className={s.rows}>
        {people.map((m) => {
          const by = m.steps.health?.by;
          const title = m.isMe ? t("renewal.health.ofMe") : t("renewal.health.of", { name: m.member.name });
          if (!m.canAnswerHealth) {
            return (
              <li key={m.member.id} className={b.closer}>
                <span className={u.rowTitle}>{title}</span>
                <span className={u.rowDetail}>{by ? reviewedText(t, by) : t("renewal.health.notAble")}</span>
              </li>
            );
          }
          return (
            <li key={m.member.id}>
              <Row
                href={`${STEP_PLACE.health}/${placeOf(m)}`}
                plain={by !== undefined}
                lead={by ? <Tick /> : <Initial>{m.member.name.charAt(0)}</Initial>}
                title={title}
                detail={by ? reviewedText(t, by) : t(m.healthOpened ? "renewal.health.leftAnswer" : "renewal.health.left")}
              />
            </li>
          );
        })}
      </ul>
    </StepScreen>
  );
}

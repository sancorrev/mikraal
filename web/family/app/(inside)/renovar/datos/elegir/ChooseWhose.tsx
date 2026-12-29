"use client";

import { CloseLink } from "@/components/inside/CloseLink";
import { Initial, RowButton, Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { placeOf } from "@/lib/renewal/load";
import { fromRenewal, STEP_PLACE } from "@/lib/renewal/places";
import { continuing } from "@/lib/renewal/steps";
import { useStepNav } from "@/lib/step-nav";
import { useRenewal } from "../../RenewalProvider";
import u from "@/components/inside/inside.module.css";
import s from "../../renewal.module.css";

/** 32 · «Cambiar», with several children: whose data. The form that follows takes the place of this. */
export function ChooseWhose() {
  const t = useT();
  const nav = useStepNav();
  const { renewal, records } = useRenewal();
  return (
    <main className={u.page}>
      <div className={[u.margin, s.page].join(" ")}>
        <CloseLink back href={STEP_PLACE.data} />
        <Title as="h1" size={44}>{t("review.whose")}</Title>
        <ul className={s.rows}>
          {continuing(renewal.members).filter((m) => records[m.member.id]?.data).map((m) => (
            <li key={m.member.id}>
              <RowButton plain={false} lead={<Initial>{m.member.name.charAt(0)}</Initial>} title={m.member.name} onClick={() => nav.replace(fromRenewal(`/familia/${placeOf(m)}/datos/cambiar`, "datos"))} />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

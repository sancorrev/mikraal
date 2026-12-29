"use client";

import type { ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { Initial, RowButton, RowIcon, Title } from "@/components/inside/pieces";
import { fromReview, reviewPlace } from "@/components/inside/ReviewProvider";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useStepNav } from "@/lib/step-nav";
import { delivered, documentText } from "@/lib/update-periods/describe";
import { loadReview, Waiting, type Reviewed } from "../../usePeriod";
import u from "@/components/inside/inside.module.css";
import f from "../../../../familia/family.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "../../review.module.css";

/** 31 · «Cambiar», with several children: whose data. The form that follows takes the place of this. */
export function ChooseWhose({ periodId }: { periodId: string }) {
  const go = useGo(periodId);
  return (
    <Choosing periodId={periodId} title="review.whose">
      {(people) => (
        <ul className={s.rows}>
          {people.map((p) => (
            <li key={p.member.id}><RowButton plain={false} lead={<Initial>{p.member.name.charAt(0)}</Initial>} title={p.member.name} onClick={() => go(`/familia/${p.place}/datos/cambiar`)} /></li>
          ))}
        </ul>
      )}
    </Choosing>
  );
}

/** 31 · «Enviar uno nuevo»: which document, and whose. */
export function ChooseDocument({ periodId }: { periodId: string }) {
  const t = useT();
  const locale = useLocale();
  const go = useGo(periodId);
  return (
    <Choosing periodId={periodId} title="review.which">
      {(people) =>
        people.map((p) => (
          <section key={p.member.id} className={b.section}>
            {!p.isMe && <Title as="h2" size={27}>{p.member.name}</Title>}
            {delivered(p.documents).length === 0 && <p>{t("child.noDocuments")}</p>}
            <ul className={s.rows}>
              {delivered(p.documents).map((d) => (
                <li key={d.type.id}>
                  <RowButton
                    plain={false}
                    lead={<RowIcon name="document" />}
                    title={d.type.name}
                    detail={documentText(t, locale, d)?.replace(`${d.type.name}: `, "")}
                    onClick={() => go(`/familia/${p.place}/documentos/${d.type.id}/entregar`)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      }
    </Choosing>
  );
}

function useGo(periodId: string) {
  const nav = useStepNav();
  return (href: string) => nav.replace(fromReview(href, periodId));
}

function Choosing({ periodId, title, children }: { periodId: string; title: MessageKey; children: (people: Reviewed[]) => ReactNode }) {
  const t = useT();
  const back = reviewPlace(periodId);
  const loaded = useLoaded(periodId, () => loadReview(periodId));
  if (!loaded.data) return <Waiting back={back} loaded={loaded} />;
  return (
    <main className={u.page}>
      <div className={[u.margin, f.page].join(" ")}>
        <CloseLink back href={back} />
        <Title as="h1" size={44}>{t(title)}</Title>
        {children(loaded.data.people)}
      </div>
    </main>
  );
}

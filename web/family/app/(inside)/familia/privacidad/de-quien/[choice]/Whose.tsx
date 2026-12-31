"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { Initial, Row, Title, WithBar } from "@/components/inside/pieces";
import { Waiting } from "@/components/inside/privacy/pieces";
import { Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import type { Right } from "@/lib/children/types";
import { chosenPlace, PRIVACY, type Choice } from "@/lib/privacy/places";
import { everybody } from "@/lib/whose";
import u from "@/components/inside/inside.module.css";
import f from "@/app/(inside)/familia/family.module.css";

/** What each screen asks for, so nobody is taken where they will be told no. */
const RIGHT: Record<Choice, Right> = { dato: "documents", autorizado: "view", salud: "view" };
const TITLE: Record<Choice, MessageKey> = { dato: "privacy.whose.dato", autorizado: "privacy.whose.autorizado", salud: "privacy.whose.salud" };

/** 43 · With more than one person, whose. With one, straight to the screen there already is. */
export function Whose({ choice }: { choice: Choice }) {
  const t = useT();
  const router = useRouter();
  const loaded = useLoaded(choice, everybody);
  const people = loaded.data?.filter((p) => p.myRights.includes(RIGHT[choice]));
  const only = people?.length === 1 ? chosenPlace[choice](people[0]!.place) : undefined;
  useEffect(() => {
    if (only) router.replace(only);
  }, [only, router]);
  return (
    <WithBar busy={loaded.loading}>
      <div className={[u.margin, f.page].join(" ")}>
        <CloseLink href={PRIVACY} label="privacy.back" back />
        <Title as="h1" size={44}>{t(TITLE[choice])}</Title>
        {people && <Staleness at={loaded.at} error={loaded.error} />}
        {!people || only ? <Waiting loaded={loaded} titled /> : people.length === 0 ? <p>{t("privacy.whoseNobody")}</p> : (
          <ul className={u.rows}>
            {people.map((p) => (
              <li key={p.place}><Row href={chosenPlace[choice](p.place)} lead={<Initial>{p.name.charAt(0)}</Initial>} title={p.isMe ? t("privacy.you") : p.name} detail={p.section?.name} /></li>
            ))}
          </ul>
        )}
      </div>
    </WithBar>
  );
}

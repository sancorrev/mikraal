"use client";

import { useInside } from "@/components/inside/InsideProvider";
import { Initial, Row, Title, WithBar } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { SquareLink } from "@/components/ui";
import { childrenApi } from "@/lib/children/client";
import u from "@/components/inside/inside.module.css";
import f from "../../../familia/family.module.css";

/** Not drawn: the same document is missing for several children, which the home tells in one row. Whose first. */
export function WhoseDocument({ typeId, members }: { typeId: string; members: string[] }) {
  const t = useT();
  const { group } = useInside();
  const { data, error, loading, reload } = useLoaded(group?.id ?? "", childrenApi.list);
  const children = data?.children.filter((c) => members.includes(c.id));
  return (
    <WithBar busy={loading}>
      <div className={[u.margin, f.page].join(" ")}>
        <SquareLink href="/inicio" label={t("common.back")} />
        <div className={f.intro}>
          <Title as="h1" size={44}>{t("deliver.whose")}</Title>
          <p className={u.help17}>{t("deliver.whoseHelp")}</p>
        </div>
        {children && (
          <ul className={u.rows}>
            {children.map((c) => (
              <li key={c.id}><Row href={`/familia/${c.id}/documentos/${typeId}`} lead={<Initial>{c.name.charAt(0)}</Initial>} title={c.name} detail={c.section?.name} /></li>
            ))}
          </ul>
        )}
        {!children && (error === undefined || loading ? <Loading untitled /> : <LoadFailed error={error} retry={reload} />)}
      </div>
    </WithBar>
  );
}

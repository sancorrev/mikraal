"use client";

import Link from "next/link";
import { Segments, Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { LeafCorner } from "@/components/LeafCorner";
import { Icon } from "@/components/ui";
import type { DocumentCount } from "@/lib/children/types";
import u from "@/components/inside/inside.module.css";

/**
 * The big card of a child, or of oneself: how their documents are and what is one's turn. Without `documents`, it says
 * that they could not be loaded, never that they are up to date.
 */
export function PersonCard(props: { href: string; name: string; section?: string; documents?: DocumentCount; loading?: boolean; isMe?: boolean }) {
  const t = useT();
  const { documents: d, isMe } = props;
  const yours = !d?.yours ? t(isMe ? "family.seeMyRecord" : "family.seeRecord") : d.yours === 1 ? t("family.yoursOne") : t("family.yoursMany", { count: d.yours });
  return (
    <Link href={props.href} className={u.childCard}>
      <LeafCorner size={17} />
      <span className={u.childName}>
        <Title as="span" size={44}>{props.name}</Title>
        {props.section && <span>{props.section}</span>}
      </span>
      <span className={u.childCount}>
        {d ? (
          <>
            <span>{d.total > 0 ? t("family.documents", { done: d.upToDate, total: d.total }) : t("child.noDocuments")}</span>
            {d.total > 0 && <Segments done={d.upToDate} total={d.total} />}
          </>
        ) : (
          <span>{t(props.loading ? "inside.loading" : isMe ? "family.myDocumentsFailed" : "family.documentsFailed")}</span>
        )}
        <span className={u.childAction}>
          <span>{yours}</span>
          <Icon name="arrowRight" />
        </span>
      </span>
    </Link>
  );
}

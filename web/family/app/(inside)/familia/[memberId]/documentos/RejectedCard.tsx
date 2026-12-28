"use client";

import type { ReactNode } from "react";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Icon } from "@/components/ui";
import { dayMonth } from "@/lib/dates";
import type { ChangeRequest } from "@/lib/documents/types";
import u from "@/components/inside/inside.module.css";
import s from "../../family.module.css";

/** A delivery the group rejected, with its reason exactly as written. */
export function RejectedCard({ request, title, children }: { request: ChangeRequest; title?: string; children?: ReactNode }) {
  const t = useT();
  const locale = useLocale();
  return (
    <section className={u.lilaCard}>
      <div className={s.reasonTitle}>
        <p className={s.rejectedOn}>
          <Icon name="attention" size={20} />
          <span>{t("documents.rejectedOn", { date: dayMonth(locale, request.resolvedAt ?? request.submittedAt) })}</span>
        </p>
        {title && <Title as="h2" size={34}>{title}</Title>}
      </div>
      {request.familyMessage && (
        <div>
          <p className={s.small}>{t("documents.reason")}</p>
          <p className={s.strong}>«{request.familyMessage}»</p>
        </div>
      )}
      {children}
    </section>
  );
}

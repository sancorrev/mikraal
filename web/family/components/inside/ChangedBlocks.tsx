"use client";

import { useT } from "@/components/Locale";
import { Title } from "./pieces";
import s from "./blocks.module.css";

interface Changed {
  title: string;
  /** One for each thing that is not the same: `item`, what it is about, and `label`, which part of it. */
  changes: readonly { item?: string; label?: string; before: string; after: string }[];
}

/** What changes, with what there was and what there will be (27, 28 and 30). */
export function ChangedBlocks({ blocks }: { blocks: readonly Changed[] }) {
  const t = useT();
  return (
    <>
      {blocks.map((b) => (
        <section key={b.title} className={s.section}>
          <Title as="h2" size={27}>{b.title}</Title>
          {b.changes.map((c, i) => (
            <div key={i} className={s.section}>
              {c.item !== undefined && c.item !== b.changes[i - 1]?.item && <p className={s.semibold}>{c.item}</p>}
              <div className={s.change}>
                {c.label && <p className={s.name}>{c.label}</p>}
                <dl>
                  <div><dt>{t("health.before")}</dt><dd>{c.before}</dd></div>
                  <div className={s.after}><dt>{t("health.now")}</dt><dd>{c.after}</dd></div>
                </dl>
              </div>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}

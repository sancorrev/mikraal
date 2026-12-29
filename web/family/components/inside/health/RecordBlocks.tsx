"use client";

import type { ReactNode } from "react";
import { Initial, Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Icon } from "@/components/ui";
import { allergyFields, contactDetail, extraText, medicineFields, noOf, titleOf, unansweredOf, type Person } from "@/lib/health/describe";
import { isDetail, isList, isUnanswered, questionsOf, type Question } from "@/lib/health/questions";
import type { HealthContent, HealthFormField } from "@/lib/health/types";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";

/**
 * A health record as it is read. Three answers, three shapes: «yes» is a grey card with what the family wrote, «no» a
 * whole sentence without a background, and «unanswered» a lila card with an icon that says so.
 */
export function RecordBlocks(props: { content: HealthContent; fields: readonly HealthFormField[]; person: Person; groupName?: string }) {
  const t = useT();
  const { content, fields, person } = props;
  const contacts = content.emergencyContacts;
  return (
    <>
      <div className={s.blocks}>
        {questionsOf(fields).filter((q) => q !== "contacts").map((q) => (
          <Block key={q} question={q} title={titleOf(t, q, fields)} content={content} person={person} groupName={props.groupName} />
        ))}
      </div>
      <section className={s.section}>
        {contacts.length > 0 ? (
          <>
            <Title as="h2" size={27}>{t("health.contacts")}</Title>
            <ol className={s.people}>
              {contacts.map((c, i) => (
                <li key={i} className={s.person}>
                  <Initial main={i === 0}>{String(i + 1)}</Initial>
                  <span className={u.grow}>
                    <span className={u.rowTitle}>{c.name}</span>
                    <span className={u.rowDetail}>{contactDetail(t, c)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <Unanswered title={t("health.contacts")} detail={unansweredOf(t, "contacts", person)} />
        )}
      </section>
    </>
  );
}

function Block({ question: q, title, content, person, groupName }: { question: Question; title: string; content: HealthContent; person: Person; groupName?: string }) {
  const t = useT();
  if (isUnanswered(q, content)) return <Unanswered title={title} detail={unansweredOf(t, q, person)} />;
  if (isList(q) || isDetail(q)) {
    if (content[q].answer === "no") {
      return (
        <section className={[s.block, s.nothing].join(" ")}>
          <h2 className={s.name}>{title}</h2>
          <Title as="p" size={27}>{noOf(t, q, person)}</Title>
        </section>
      );
    }
    return (
      <Card title={title}>
        {isDetail(q) ? (
          <p className={s.semibold}>{content[q].details}</p>
        ) : (
          <ul className={s.items}>
            {q === "allergies"
              ? content.allergies.items.map((a, i) => <Item key={i} name={a.what} fields={allergyFields(t, a, person)} />)
              : content.medication.items.map((m, i) => <Item key={i} name={m.name} fields={medicineFields(t, m, person)} />)}
          </ul>
        )}
      </Card>
    );
  }
  return (
    <Card title={title}>
      <Title as="p" size={27}>{extraText(t, q, content)}</Title>
      {groupName && <p className={[s.small, s.soft].join(" ")}>{t("health.askedBy", { group: groupName })}</p>}
    </Card>
  );
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={s.block}>
    <h2 className={s.name}>{title}</h2>
    {children}
  </section>
);

function Item({ name, fields }: { name: string; fields: readonly (readonly [string, string])[] }) {
  return (
    <li className={s.item}>
      <Title as="p" size={27}>{name}</Title>
      {fields.length > 0 && <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    </li>
  );
}

function Unanswered({ title, detail }: { title: string; detail: string }) {
  const t = useT();
  return (
    <section className={[s.block, s.lila].join(" ")}>
      <h2 className={s.name}>{title}</h2>
      <div className={s.close}>
        <div className={s.withIcon}><Icon name="attention" size={24} /><Title as="p" size={27}>{t("health.unanswered")}</Title></div>
        <p className={s.small}>{detail}</p>
      </div>
    </section>
  );
}

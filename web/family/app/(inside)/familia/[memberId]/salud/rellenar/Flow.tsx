"use client";

import { useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useInside } from "@/components/inside/InsideProvider";
import { Leaving } from "@/components/inside/Leaving";
import { useAskBeforeUnload, useOnBack, useStepStart, type WayOut } from "@/components/inside/useSteps";
import { useLocale, useT } from "@/components/Locale";
import { SquareButton, StepBar } from "@/components/ui";
import { shortName } from "@/lib/groups/names";
import { titleOf } from "@/lib/health/describe";
import { cleared, contentOf, draftOf, missingIn, rebased, startingContent, type HealthDraft } from "@/lib/health/draft";
import { questionsOf, type Question } from "@/lib/health/questions";
import type { HealthRecord } from "@/lib/health/types";
import { joinNames } from "@/lib/people";
import { useStepNav } from "@/lib/step-nav";
import type { Whose } from "@/lib/whose";
import { Choose } from "./Choose";
import { Failed } from "./Failed";
import { QuestionStep } from "./QuestionStep";
import { Summary } from "./Summary";
import { useSending } from "./useSending";
import s from "@/components/inside/blocks.module.css";

type Stage = { at: "choose" } | { at: "question"; index: number } | { at: "summary" } | { at: "failed"; why: MessageKey };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The steps. With nothing written before, every question one by one; otherwise the person chooses what changes (28 B) and
 * only goes through that. Then what is going to be sent, with the signature.
 */
export function Flow(props: { whose: Whose; loaded: HealthRecord; out: WayOut; onSent: (requestId: string) => void }) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const { group } = useInside();
  const { whose, out } = props;
  const { leave } = out;
  const [record, setRecord] = useState(props.loaded);
  const { fields } = record.form;
  const start = startingContent(record);
  const [first, setFirst] = useState(() => draftOf(start, record));
  const [draft, setDraft] = useState<HealthDraft>(first);
  const [firstTime] = useState(!start);
  const [chosen, setChosen] = useState<readonly Question[]>([]);
  const [stage, setStage] = useState<Stage>(firstTime ? { at: "question", index: 0 } : { at: "choose" });
  const [leavingAsked, setLeavingAsked] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const { sending, send } = useSending(whose.place);
  const content = contentOf(draft, fields);
  const dirty = !same(content, contentOf(first, fields));
  const steps = questionsOf(fields).filter((q) => firstTime || chosen.includes(q));

  const go = (to: Stage, direction: "forward" | "back" = "forward") => nav.change(direction, () => setStage(to));
  const askToLeave = () => (dirty ? nav.change("forward", () => setLeavingAsked(true)) : leave());
  const stay = () => nav.change("back", () => setLeavingAsked(false));
  const back = () => {
    if (sending) return;
    if (leavingAsked) return stay();
    if (stage.at === "failed") return go({ at: "summary" }, "back");
    if (stage.at === "summary") return go({ at: "question", index: steps.length - 1 }, "back");
    if (stage.at === "question" && stage.index > 0) return go({ at: "question", index: stage.index - 1 }, "back");
    if (stage.at === "question" && !firstTime) return go({ at: "choose" }, "back");
    askToLeave();
  };
  useOnBack(out, back);
  useAskBeforeUnload(dirty);
  useStepStart(leavingAsked ? "leaving" : stage.at === "question" ? `question/${stage.index}` : stage.at);

  const submit = async () => {
    setNotices([]);
    const outcome = await send(record, content);
    switch (outcome?.kind) {
      case "sent":
        return props.onSent(outcome.requestId);
      case "moved": {
        const now = startingContent(outcome.now);
        const { draft: joined, both } = rebased(draft, { content: start, fields }, { content: now, record: outcome.now });
        setRecord(outcome.now);
        setFirst(draftOf(now, outcome.now));
        setDraft(joined);
        const list = joinNames(locale, both.map((q) => titleOf(t, q, outcome.now.form.fields)));
        setNotices([t("health.meanwhile"), ...(both.length > 0 ? [t("health.meanwhile.both", { list })] : [])]);
        return setStage({ at: "summary" });
      }
      case "other-text":
        setRecord(outcome.now);
        setNotices([t("sign.changed")]);
        return setStage({ at: "summary" });
      case "not-able":
        return leave();
      case "wrong":
        setNotices([t("health.invalid")]);
        return setStage({ at: "summary" });
      case "failed":
        return setStage({ at: "failed", why: outcome.why });
    }
  };

  const name = whose.isMe ? t("health.ofMe") : t("health.of", { name: whose.name });
  const plainTop = (icon: "close" | "chevronLeft", onClick: () => void) => (
    <>
      <SquareButton icon={icon} label={t(icon === "close" ? "sign.close" : "common.back")} onClick={onClick} />
      <p className={s.who}>{name}</p>
    </>
  );
  const groupName = group && shortName(group.name);

  if (leavingAsked) return <Leaving header={plainTop("chevronLeft", stay)} stays={t(record.approved ? "health.leave.same" : "health.leave.never")} why={t("health.leave.why")} onStay={stay} onGo={leave} />;
  if (stage.at === "choose") {
    return (
      <Choose
        header={plainTop("close", askToLeave)}
        content={content}
        fields={fields}
        person={whose}
        chosen={chosen}
        onChange={setChosen}
        onNext={() => go({ at: "question", index: 0 })}
      />
    );
  }
  if (stage.at === "question") {
    const question = steps[stage.index]!;
    const next = () => go(stage.index + 1 < steps.length ? { at: "question", index: stage.index + 1 } : { at: "summary" });
    const total = steps.length + 1;
    return (
      <QuestionStep
        key={question}
        header={
          <>
            {/* As drawn: a cross the first time, and an arrow among the chosen ones. */}
            <SquareButton icon={firstTime ? "close" : "chevronLeft"} label={t(firstTime ? "sign.close" : "common.back")} onClick={firstTime ? askToLeave : back} />
            <div className={s.stepTop}>
              <p className={s.name}>{name}</p>
              <StepBar step={stage.index + 1} total={total} label={t("common.stepOf", { step: stage.index + 1, total })} />
            </div>
          </>
        }
        question={question}
        fields={fields}
        person={whose}
        groupName={groupName}
        firstTime={firstTime}
        draft={draft}
        before={first}
        onChange={setDraft}
        missing={missingIn(question, draft, fields)}
        onLeaveUnanswered={() => {
          setDraft(cleared(question, draft));
          next();
        }}
        onNext={next}
      />
    );
  }
  const summary = { approved: record.approved?.content, content, fields, person: whose, groupName };
  if (stage.at === "failed") return <Failed header={plainTop("chevronLeft", back)} {...summary} why={stage.why} sending={sending} onRetry={() => void submit()} />;
  return (
    <Summary
      header={plainTop("chevronLeft", back)}
      {...summary}
      notices={notices}
      declaration={record.declaration}
      nothing={!dirty && !firstTime}
      sending={sending}
      onSend={() => void submit()}
    />
  );
}

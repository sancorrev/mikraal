"use client";

import { useCallback, useState } from "react";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import { moment } from "@/lib/dates";
import { ROUTES } from "@/lib/navigation/routes";
import { periods } from "@/lib/periods";
import { PERIODS } from "@/lib/periods/routes";
import type { ReminderResult, Tracking } from "@/lib/periods/types";
import { decide } from "@/lib/requests/overtaken";
import { useResource } from "@/lib/use-resource";
import { ChoiceFilter } from "../ChoiceFilter";
import { DoneNotice } from "../DoneNotice";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { PageLayout } from "../PageLayout";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Answer } from "./Answer";
import { PeriodStatus, sectionNames } from "./PeriodStatus";

/** Who has answered a review, what they said and who is missing. */
export function PeriodPage({ id }: { id: string }) {
  const t = useTexts();
  const [tracking, reload] = useResource(useCallback((signal: AbortSignal) => periods.tracking(id, signal), [id]));
  return (
    <KraalPage
      title={tracking.status === "ready" ? sectionNames(t, tracking.data.updatePeriod) : t("periods.title")}
      trail={[{ label: t("nav.roster"), href: ROUTES.roster }, { label: t("periods.title"), href: PERIODS }]}
    >
      <ResourceView resource={tracking} onRetry={reload}>
        {(data) => <Loaded tracking={data} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

function Loaded({ tracking, onChanged }: { tracking: Tracking; onChanged: () => void }) {
  const t = useTexts();
  const [done, setDone] = useState<string>();
  const [section, setSection] = useState(EVERY);
  const { updatePeriod: period } = tracking;
  const sections = choicesOf([...tracking.pending, ...tracking.responded].map(({ member }) => member.section));
  const chosen = inUse(section, sections);
  const isShown = ({ member }: { member: { section?: { id: string } } }) => chosen === EVERY || member.section?.id === chosen;
  const pending = tracking.pending.filter(isShown);
  const responded = tracking.responded.filter(isShown);

  return (
    <div className="flex flex-col gap-5 desktop:gap-4">
      <DoneNotice text={done} />
      <PageLayout
        summary={
          <>
            <Card className="flex flex-col gap-5 compact:gap-4">
              <PeriodStatus period={period} />
              {period.open && (
                <Actions
                  tracking={tracking}
                  onDone={(text) => {
                    setDone(text);
                    onChanged();
                  }}
                  onOvertaken={onChanged}
                />
              )}
            </Card>
            <Section level={2} title={t("periods.message")}>
              <p className="whitespace-pre-line wrap-anywhere">{period.message}</p>
            </Section>
          </>
        }
      >
        <Toolbar>
          <ChoiceFilter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={chosen} onChange={setSection} />
        </Toolbar>
        <Section level={2} title={`${t("periods.pending")} (${pending.length})`}>
          {pending.length === 0 ? (
            <p>{t(period.open ? "periods.pending.none" : "periods.pending.noneClosed")}</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {pending.map(({ member, lastRemindedAt }) => (
                <li key={member.id} className="flex flex-col py-3 last:pb-0 compact:flex-row compact:flex-wrap compact:items-baseline compact:justify-between compact:gap-x-4 compact:py-2">
                  <span className="text-strong">{member.name} {member.surnames}</span>
                  <span className="text-small text-ink-soft">
                    <Reminded sectionName={member.section?.name} at={lastRemindedAt} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section level={2} title={`${t("periods.responded")} (${responded.length})`}>
          {responded.length === 0 ? (
            <p>{t("periods.responded.none")}</p>
          ) : (
            <>
              {responded.some(({ blocks }) => Object.values(blocks).includes("changed")) && <p>{t("periods.changed.help")}</p>}
              <ul className="@container divide-y divide-line border-t border-line">
                {responded.map((one) => (
                  <Answer key={one.member.id} answer={one} />
                ))}
              </ul>
            </>
          )}
        </Section>
      </PageLayout>
    </div>
  );
}

function Reminded({ sectionName, at }: { sectionName: string | undefined; at: string | undefined }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const reminded = at ? t("periods.pending.reminded", { date: moment(at, timeZone, locale) }) : t("periods.pending.notReminded");
  return [sectionName, reminded].filter(Boolean).join(" · ");
}

interface ActionsProps {
  tracking: Tracking;
  onDone: (text: string) => void;
  /** It was closed meanwhile. */
  onOvertaken: () => void;
}

/** Reminding whoever is missing, as the server says there are today, and closing before the last day. */
function Actions({ tracking: { updatePeriod: period, pending, remindableFamilies: count }, onDone, onOvertaken }: ActionsProps) {
  const t = useTexts();
  const [asking, setAsking] = useState<"remind" | "close">();
  const stop = () => setAsking(undefined);

  // The server is asked again behind, but the number is not awaited: what it has just done is what it says.
  const remind = async () => {
    let result: ReminderResult | undefined;
    await decide(async () => void (result = await periods.remind(period.id)), async () => t("periods.remind.over"));
    if (result) onDone(reminderText(t, result));
  };
  const close = async () => {
    await periods.close(period.id);
    onDone(t("periods.close.done"));
  };

  return (
    <div className="flex flex-col gap-3">
      {pending.length > 0 && count === 0 && <p>{t("periods.remind.nobody")}</p>}
      <div className="flex flex-col gap-2">
        {count > 0 && (
          <Button variant="primary" size="lg" onClick={() => setAsking("remind")}>
            {t(count === 1 ? "periods.remind.one" : "periods.remind.many", { count })}
          </Button>
        )}
        <Button size="lg" onClick={() => setAsking("close")}>
          {t("periods.close")}
        </Button>
      </div>
      <ReviewDialog isOpen={asking === "remind"} onOpenChange={stop}>
        <DecisionForm
          title={t("periods.remind.title")}
          description={t("periods.remind.text")}
          confirmLabel={t("periods.remind.confirm")}
          onConfirm={remind}
          onDone={stop}
          onOvertaken={() => {
            stop();
            onOvertaken();
          }}
        />
      </ReviewDialog>
      <ReviewDialog isOpen={asking === "close"} onOpenChange={stop}>
        <DecisionForm title={t("periods.close.title")} description={t("periods.close.text")} confirmLabel={t("periods.close")} onConfirm={close} onDone={stop} />
      </ReviewDialog>
    </div>
  );
}

const reminderText = (t: ReturnType<typeof useTexts>, { reminded: count, alreadyRemindedToday: already }: ReminderResult) =>
  already > 0 ? t("periods.remind.already", { count, already }) : t("periods.remind.done", { count });

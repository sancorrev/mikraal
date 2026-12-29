"use client";

import { useRef, useState } from "react";
import type { MessageKey, Translate } from "@/lib/i18n";
import { Overtaken } from "@/lib/requests/overtaken";
import { settings } from "@/lib/settings";
import { changeOf, changesOf, isSame, placesOf, wrongCap, type CapDraft, type SettingChanged, type SettingsDraft } from "@/lib/settings/draft";
import type { GroupSettings } from "@/lib/settings/types";
import { CheckboxRow } from "../CheckboxRow";
import { ChoiceField } from "../ChoiceField";
import { Facts } from "../Facts";
import { FormPanel } from "../FormPanel";
import { Missing } from "../Missing";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { TextField } from "../TextField";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

interface SettingsFormProps {
  base: GroupSettings;
  draft: SettingsDraft;
  onChange: (draft: SettingsDraft) => void;
  onSaved: (latest: GroupSettings) => void;
  onOvertaken: (latest: GroupSettings) => void;
}

export function SettingsForm({ base, draft, onChange, onSaved, onOvertaken }: SettingsFormProps) {
  const t = useTexts();
  const form = useRef<HTMLFormElement>(null);
  const [wrong, setWrong] = useState<string>();
  const [hasNoChange, setHasNoChange] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const latest = useRef(base);
  const change = (part: Partial<SettingsDraft>) => {
    onChange({ ...draft, ...part });
    setWrong(undefined);
    setHasNoChange(false);
  };

  function review() {
    const section = wrongCap(draft, base);
    setWrong(section);
    if (section) {
      form.current?.querySelector<HTMLElement>(`[data-section="${section}"] [data-slot=input]`)?.focus();
      return;
    }
    const isUnchanged = changesOf(base, draft).length === 0;
    setHasNoChange(isUnchanged);
    setIsConfirming(!isUnchanged);
  }

  /** The contract takes no version with the change, so whether somebody else has saved is asked just before. */
  async function save() {
    latest.current = await settings.current();
    // What was sent before may have arrived, even if its answer was lost.
    if (changesOf(latest.current, draft).length === 0) return;
    if (!isSame(base, latest.current)) throw new Overtaken(t("settings.overtaken"));
    latest.current = await settings.change(changeOf(latest.current, draft));
  }

  return (
    <form
      ref={form}
      noValidate
      className="flex min-w-0 flex-col gap-8 desktop:gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        review();
      }}
    >
      <FormPanel>
        {base.verified ? (
          <>
            <ChoiceField
              label={t("settings.visibility")}
              help={t(`settings.visibility.${draft.visibility}.help`)}
              options={(["searchable", "link_only"] as const).map((id) => ({ id, label: t(`settings.visibility.${id}`) }))}
              value={draft.visibility}
              onChange={(visibility) => change({ visibility })}
            />
            <ChoiceField
              label={t("settings.enrollment")}
              help={t(draft.enrollmentOpen ? "settings.enrollment.open.help" : "settings.enrollment.closed.help")}
              options={(["open", "closed"] as const).map((id) => ({ id, label: t(`settings.enrollment.${id}`) }))}
              value={draft.enrollmentOpen ? "open" : "closed"}
              onChange={(id) => change({ enrollmentOpen: id === "open" })}
            />
          </>
        ) : (
          <Facts
            facts={[
              { label: t("settings.visibility"), value: t(`settings.visibility.${base.visibility}`) },
              { label: t("settings.enrollment"), value: t(base.enrollmentOpen ? "settings.enrollment.open" : "settings.enrollment.closed") },
            ]}
          />
        )}
        <div className="flex flex-col">
          <CheckboxRow label={t("settings.askSchool")} isChecked={draft.askSchool} onChange={(askSchool) => change({ askSchool })} />
          <p className="text-small text-ink-soft">{t("settings.askSchool.help")}</p>
        </div>
      </FormPanel>
      <FormPanel>
        <fieldset className="@container flex min-w-0 flex-col gap-5 compact:gap-3">
          <legend className="float-left text-strong">{t("settings.places")}</legend>
          <p className="clear-both text-small text-ink-soft">{t("settings.places.help")}</p>
          {base.sections.map(({ section, taken }) => (
            <Cap
              key={section.id}
              id={section.id}
              name={section.name}
              taken={taken}
              cap={draft.caps[section.id] ?? { isCapped: false, written: "" }}
              isWrong={wrong === section.id}
              onChange={(cap) => change({ caps: { ...draft.caps, [section.id]: cap } })}
            />
          ))}
        </fieldset>
      </FormPanel>
      <Button type="submit" variant="primary" size="lg" className="tablet:self-start">
        {t("settings.save")}
      </Button>
      <p role="status" className="empty:hidden">{hasNoChange && t("settings.noChange")}</p>
      <ReviewDialog isOpen={isConfirming} onOpenChange={setIsConfirming}>
        <DecisionForm
          title={t("settings.confirm.title")}
          description={t("settings.confirm.text")}
          confirmLabel={t("settings.save")}
          onConfirm={save}
          onDone={() => {
            setIsConfirming(false);
            onSaved(latest.current);
          }}
          onOvertaken={() => {
            setIsConfirming(false);
            onOvertaken(latest.current);
          }}
        >
          <ul className="flex list-disc flex-col gap-2 pl-5">
            {changesOf(base, draft).map((one) => (
              <li key={one.what === "capacity" ? one.section : one.what}>{changeText(t, one, draft, base)}</li>
            ))}
          </ul>
        </DecisionForm>
      </ReviewDialog>
    </form>
  );
}

interface CapProps {
  id: string;
  name: string;
  taken: number;
  cap: CapDraft;
  isWrong: boolean;
  onChange: (cap: CapDraft) => void;
}

/** The places of a section, next to the ones taken. No cap and zero places are told apart in words. */
function Cap({ id, name, taken, cap, isWrong, onChange }: CapProps) {
  const t = useTexts();
  const helpId = `cap-${id}`;
  return (
    <div data-section={id} className="flex flex-col gap-1 compact:gap-0 compact:border-t compact:border-line compact:pt-3 @min-[26rem]:grid @min-[26rem]:grid-cols-[minmax(0,1fr)_10rem] @min-[26rem]:gap-x-6">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 @min-[26rem]:justify-start">
        <span className="text-strong">{name}</span>
        <span className="text-small text-ink-soft tabular-nums">{t(taken === 1 ? "settings.taken.one" : "settings.taken.many", { count: taken })}</span>
      </p>
      <div className="@min-[26rem]:col-start-1">
        <CheckboxRow label={t("settings.cap", { section: name })} isChecked={cap.isCapped} onChange={(isCapped) => onChange({ ...cap, isCapped })} />
      </div>
      {cap.isCapped && (
        <div className="@min-[26rem]:col-start-2 @min-[26rem]:row-span-3 @min-[26rem]:row-start-1">
          <TextField
            label={t("settings.cap.places", { section: name })}
            value={cap.written}
            maxLength={3}
            inputMode="numeric"
            isRequired
            isInvalid={isWrong}
            describedBy={helpId}
            onChange={(written) => onChange({ ...cap, written })}
          />
        </div>
      )}
      <div id={helpId} className="text-small text-ink-soft @min-[26rem]:col-start-1">
        {isWrong ? <Missing text={t("settings.cap.wrong")} /> : t(capHelp(cap, taken))}
      </div>
    </div>
  );
}

function capHelp(cap: CapDraft, taken: number): MessageKey {
  const places = placesOf(cap);
  if (places === undefined) return "settings.cap.none";
  if (places === null) return "settings.cap.write";
  if (places === 0) return "settings.cap.zero";
  return places <= taken ? "settings.cap.full" : "settings.cap.free";
}

function changeText(t: Translate, one: SettingChanged, draft: SettingsDraft, { sections }: GroupSettings): string {
  switch (one.what) {
    case "visibility":
      return t(`settings.confirm.${draft.visibility}`);
    case "enrollmentOpen":
      return t(draft.enrollmentOpen ? "settings.confirm.open" : "settings.confirm.closed");
    case "askSchool":
      return t(draft.askSchool ? "settings.confirm.school" : "settings.confirm.noSchool");
    case "capacity": {
      const places = (count: number | undefined) => (count === undefined ? t("settings.places.none") : t(count === 1 ? "settings.places.one" : "settings.places.many", { count }));
      const name = sections.find(({ section }) => section.id === one.section)?.section.name ?? "";
      return t("settings.confirm.places", { section: name, after: places(one.after), before: places(one.before) });
    }
  }
}

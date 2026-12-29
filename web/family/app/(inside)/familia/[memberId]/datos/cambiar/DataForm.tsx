"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Field } from "@/components/controls";
import { DayField } from "@/components/inside/DayField";
import { Leaving } from "@/components/inside/Leaving";
import { RowButton, RowIcon, Title } from "@/components/inside/pieces";
import { useAskBeforeUnload, useOnBack, useStepStart, type WayOut } from "@/components/inside/useSteps";
import { useLocale, useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Icon, Notice, SquareButton, uiStyles } from "@/components/ui";
import { addressLines, FIELD_TITLE, valueOf, valueText } from "@/lib/data-changes/describe";
import { FIELDS, inFront, MAX, openRequest, rebased, saysMore, wrongIn } from "@/lib/data-changes/request";
import type { Reason, Target } from "@/lib/data-changes/send";
import type { Address, DataChanges, DataField, MemberData } from "@/lib/data-changes/types";
import { dayMonth } from "@/lib/dates";
import { joinNames } from "@/lib/people";
import { useStepNav } from "@/lib/step-nav";
import type { Whose } from "@/lib/whose";
import { AddressStep, type Housemate } from "./AddressStep";
import { useSendingData } from "./useSendingData";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "./change-data.module.css";

const WRONG: Partial<Record<DataField, MessageKey>> = { name: "data.wrong.name", surnames: "data.wrong.surnames", birthDate: "data.wrong.birthDate", phone: "data.wrong.phone" };

const FAILED: Record<Exclude<Reason, "not-able">, MessageKey> = { offline: "data.failed.offline", server: "data.failed.server", wrong: "data.invalid" };
/** The same, when somebody's did arrive: whose is said first. */
const SOME_FAILED: Record<Reason, MessageKey> = { offline: "data.failed.some", server: "data.failed.some", "not-able": "data.failed.someNotAble", wrong: "data.failed.someWrong" };

/** A new address, and who lives there. */
interface Move {
  address: Address;
  /** Whether it is also for the person whose record this is. */
  here: boolean;
  others: Housemate[];
}

/** 30 · «¿Qué ha cambiado?»: every datum with what it says now, to write over it. */
export function DataForm(props: { whose: Whose; loaded: DataChanges; fix?: { field: DataField; value: MemberData }; out: WayOut; onSent: (people: { id: string; name: string }[], isMe: boolean) => void }) {
  const { whose, fix, out } = props;
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const nav = useStepNav();
  const [changes, setChanges] = useState(props.loaded);
  const [written, setWritten] = useState<MemberData>(() => {
    const now = inFront(props.loaded);
    return fix && fix.field !== "address" ? { ...now, [fix.field]: fix.value[fix.field] } : now;
  });
  const [move, setMove] = useState<Move>();
  /** What was under review and the person wants to write again. */
  const [reopened, setReopened] = useState<readonly DataField[]>(fix ? [fix.field] : []);
  const [stage, setStage] = useState<"form" | "address" | "leaving">(fix?.field === "address" ? "address" : "form");
  const [showWrong, setShowWrong] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const form = useRef<HTMLDivElement>(null);
  const { sending, send } = useSendingData();

  const mine: MemberData = move?.here ? { ...written, address: move.address } : written;
  const dirty = saysMore(changes, mine) || Boolean(move?.others.length);
  const wrong = wrongIn(mine);
  const open = openRequest(changes);
  const pending = (open?.fields ?? []).filter((f) => !reopened.includes(f) && !(f === "address" && move?.here));

  const go = (to: typeof stage, direction: "forward" | "back" = "forward") => nav.change(direction, () => setStage(to));
  const leave = () => (dirty ? go("leaving") : out.leave());
  useOnBack(out, () => {
    if (sending) return;
    if (stage === "form") leave();
    else go("form", "back");
  });
  useAskBeforeUnload(dirty);
  useStepStart(stage);

  const write = (field: DataField, value: string) => setWritten((w) => ({ ...w, [field]: value }));
  const reopen = (field: DataField) => {
    if (field === "address") return go("address");
    setReopened((r) => [...r, field]);
    // The field takes the place of the row that was pressed.
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[data-field="${field}"] input`)?.focus());
  };

  const submit = async () => {
    setNotices([]);
    const [first] = FIELDS.filter((f) => wrong[f]);
    if (first) {
      setShowWrong(true);
      const field = form.current?.querySelector<HTMLElement>(`[data-field="${first}"]`);
      field?.querySelector("input")?.focus();
      // What is wrong is written under the field, and the button would cover it.
      requestAnimationFrame(() => field?.scrollIntoView({ block: "center" }));
      return;
    }
    const others = (move?.others ?? []).map(({ place, name, changes: theirs }): Target => ({ place, name, changes: theirs, written: { ...inFront(theirs), address: move!.address } }));
    const targets: Target[] = [{ place: whose.place, name: whose.name, changes, written: mine }, ...others];
    const outcome = await send(targets);
    switch (outcome?.kind) {
      case "sent":
        return props.onSent(targets.filter((x) => x !== targets[0] || saysMore(changes, mine)).map((x) => ({ id: x === targets[0] ? whose.id : x.place, name: x.name })), whose.isMe);
      case "moved": {
        const { now } = outcome;
        const mineNow = now[whose.place];
        const both = mineNow ? rebased(mine, changes, mineNow) : undefined;
        if (mineNow && both) {
          setChanges(mineNow);
          setWritten(both.written);
          setReopened([...reopened, ...both.both]);
        }
        setMove((m) => m && { ...m, others: m.others.map((o) => ({ ...o, changes: now[o.place] ?? o.changes })) });
        const list = both?.both.map((f) => t(FIELD_TITLE[f])) ?? [];
        return setNotices([t("data.meanwhile"), ...(list.length > 0 ? [t("data.meanwhile.both", { list: joinNames(locale, list) })] : [])]);
      }
      case "failed": {
        const { arrived, left, why } = outcome;
        if (arrived.length > 0) return setNotices([t(SOME_FAILED[why], { arrived: joinNames(locale, arrived), left: joinNames(locale, left) })]);
        return why === "not-able" ? out.leave() : setNotices([t(FAILED[why])]);
      }
    }
  };

  const name = whose.isMe ? t("data.ofMe") : whose.name;
  if (stage === "leaving") {
    const stay = () => go("form", "back");
    return (
      <Leaving
        header={<><SquareButton icon="chevronLeft" label={t("common.back")} onClick={stay} /><p className={b.who}>{name}</p></>}
        stays={t("data.leave.same")}
        why={t("data.leave.why")}
        onStay={stay}
        onGo={out.leave}
      />
    );
  }
  if (stage === "address") {
    return (
      <AddressStep
        whose={whose}
        name={name}
        address={move?.address ?? (fix?.field === "address" ? fix.value.address : undefined) ?? mine.address}
        chosen={move && { here: move.here, others: move.others.map((o) => o.place) }}
        onBack={() => go("form", "back")}
        onUse={(moved) => {
          setMove(moved);
          go("form", "back");
        }}
      />
    );
  }

  const text = (field: "name" | "surnames" | "phone" | "school", type?: string) =>
    !pending.includes(field) && (
      <div key={field} data-field={field}>
        <Field
          label={t(FIELD_TITLE[field])}
          type={type}
          value={written[field] ?? ""}
          maxLength={MAX[field]}
          autoComplete="off"
          error={showWrong && wrong[field] ? t(WRONG[field]!) : undefined}
          onChange={(e) => write(field, e.target.value)}
        />
      </div>
    );
  const moved = move?.here || Boolean(move?.others.length);
  return (
    <Screen
      gap={28}
      offlineMessage="data.offline"
      header={<><SquareButton icon="close" label={t("sign.close")} onClick={leave} /><p className={b.who}>{name}</p></>}
      actions={
        <>
          {notices.map((n) => <Notice key={n}>{n}</Notice>)}
          {!dirty || !online ? (
            <Button kind="disabled">{t(dirty ? "data.send" : "data.nothingChanged")}</Button>
          ) : (
            <Button arrow aria-busy={sending} onClick={() => void submit()}>{sending ? t("common.busy") : t("data.send")}</Button>
          )}
        </>
      }
    >
      <div className={b.heading}>
        <Title as="h1" size={44} focusable>{t("health.whatChanged")}</Title>
        <p className={u.help17}>{t("data.help")}</p>
      </div>
      <div ref={form} className={s.fields}>
        {text("name")}
        {text("surnames")}
        {!pending.includes("birthDate") && (
          <div data-field="birthDate">
            <DayField
              label={t(FIELD_TITLE.birthDate)}
              value={written.birthDate ?? ""}
              max={new Date().toISOString().slice(0, 10)}
              error={showWrong && wrong.birthDate ? t(WRONG.birthDate!) : undefined}
              onChange={(value) => write("birthDate", value)}
            />
          </div>
        )}
        {(!pending.includes("address") || moved) && (
          <button type="button" className={[uiStyles.field, s.address, moved ? s.addressNew : ""].join(" ")} onClick={() => go("address")}>
            <span className={uiStyles.fieldBody}>
              <span className={uiStyles.fieldLabel}>{t(moved ? "data.newAddress" : "child.address")}</span>
              <span className={s.addressText}>{moved ? addressLines(move!.address) : valueText(t, locale, "address", mine)}</span>
              {move && move.others.length > 0 && (
                <span className={s.alsoFor}>{t(move.here ? "data.alsoFor" : "data.onlyFor", { list: joinNames(locale, move.others.map((o) => o.name)) })}</span>
              )}
            </span>
            <Icon name={moved ? "pencil" : "chevronRight"} />
          </button>
        )}
        {text("phone", "tel")}
        {changes.schoolAsked && text("school")}
        {open &&
          pending.map((f) => (
            <RowButton
              key={f}
              onClick={() => reopen(f)}
              lead={<RowIcon name="clock" />}
              over={t("data.inReview", { field: whose.isMe ? t(FIELD_TITLE[f]) : t("data.fieldOf", { field: t(FIELD_TITLE[f]), name: whose.name }) })}
              title={valueOf(locale, f, open.value) ?? t("data.removed")}
              detail={[
                t("data.askedOn", { date: dayMonth(locale, open.submittedAt) }),
                changes.current && t("data.saysNow", { value: valueText(t, locale, f, changes.current).replace("\n", ", ") }),
              ].filter(Boolean).join(" ")}
            />
          ))}
      </div>
    </Screen>
  );
}

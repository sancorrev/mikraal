"use client";

import type { MessageKey } from "@mikraal/common/i18n";
import { Top } from "@/components/inside/activities/pieces";
import { useInside } from "@/components/inside/InsideProvider";
import { AreaFailed, Row, RowIcon, Section, Title, WithBar } from "@/components/inside/pieces";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Icon, type IconName } from "@/components/ui";
import { privacyApi } from "@/lib/privacy/client";
import { lastOfEach, requestState } from "@/lib/privacy/describe";
import { choicePlace, COPY, DELETE, LEAVE, legalPlace, requestPlace, RETENTION } from "@/lib/privacy/places";
import type { RightsRequest } from "@/lib/privacy/types";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";

interface Way {
  href: string;
  icon: IconName;
  title: MessageKey;
  detail?: MessageKey;
}
const SEE: readonly Way[] = [
  { href: COPY, icon: "download", title: "privacy.copy", detail: "privacy.copyDetail" },
  { href: choicePlace("dato"), icon: "pencil", title: "privacy.correct", detail: "privacy.correctDetail" },
  { href: choicePlace("autorizado"), icon: "document", title: "privacy.consents", detail: "privacy.consentsDetail" },
  { href: choicePlace("salud"), icon: "eye", title: "privacy.whoSaw" },
];
const LEAVE_GROUP: Way = { href: LEAVE, icon: "signOut", title: "privacy.leaveGroup", detail: "privacy.leaveGroupDetail" };
const DELETE_ACCOUNT: Way = { href: DELETE, icon: "ban", title: "privacy.delete", detail: "privacy.deleteDetail" };
const HOW_LONG: Way = { href: RETENTION, icon: "clock", title: "privacy.retention" };
const TEXTS: readonly Way[] = [
  { href: legalPlace("privacidad"), icon: "document", title: "privacy.text.privacidad" },
  { href: legalPlace("aviso-legal"), icon: "document", title: "privacy.text.aviso-legal" },
  { href: legalPlace("cookies"), icon: "document", title: "privacy.text.cookies" },
];

/** 43 · Everything the family can do with its data, by what it wants and not by the name of the right. Without a group, only what is the account's. */
export function Hub() {
  const t = useT();
  const { group } = useInside();
  return (
    <WithBar>
      <Top href="/familia" label="privacy.backToFamily" back name={t("privacy.family")}><Title as="h1" size={44}>{t("privacy.title")}</Title></Top>
      <div className={[u.margin, a.body].join(" ")}>
        {group && <Requests groupId={group.id} />}
        {group && <Ways title="privacy.seeAndCorrect" ways={SEE} />}
        <Ways title="privacy.leaving" ways={group ? [LEAVE_GROUP, DELETE_ACCOUNT] : [DELETE_ACCOUNT]} />
        <Ways title="privacy.more" ways={group ? [HOW_LONG, ...TEXTS] : TEXTS} />
      </div>
    </WithBar>
  );
}

function Ways({ title, ways }: { title: MessageKey; ways: readonly Way[] }) {
  const t = useT();
  return (
    <Section title={t(title)} className={u.tight}>
      <ul className={[u.rows, u.rowsPlain].join(" ")}>
        {ways.map((w) => <li key={w.href}><Row plain href={w.href} lead={<RowIcon low name={w.icon} />} title={t(w.title)} detail={w.detail && t(w.detail)} /></li>)}
      </ul>
    </Section>
  );
}

/** What was asked and how it goes: the open ones first, and the last answer of whoever has none open. */
function Requests({ groupId }: { groupId: string }) {
  const t = useT();
  const { data, error, loading, reload } = useLoaded(groupId, privacyApi.requests, { watch: true });
  if (!data) return error === undefined ? null : <AreaFailed title={t("privacy.requestsFailed")} retry={reload} busy={loading} />;
  const said = lastOfEach(data);
  if (said.length === 0) return null;
  return <ul className={u.rows}>{[...said].sort((x, y) => Number(isOpen(y)) - Number(isOpen(x))).map((r) => <RequestRow key={r.id} request={r} />)}</ul>;
}
const isOpen = (r: RightsRequest) => r.status === "submitted" || r.status === "accepted";

function RequestRow({ request: r }: { request: RightsRequest }) {
  const t = useT();
  const locale = useLocale();
  const { icon, text, open } = requestState(t, locale, r);
  return (
    <li>
      <Row className={open ? a.asks : undefined} href={requestPlace(r.id)} title={askedText(t, r)} detail={<span className={a.state}><Icon name={icon} size={18} /><span>{text}</span></span>} />
    </li>
  );
}

function askedText(t: ReturnType<typeof useT>, { kind, member, submittedByMe, submittedByName }: RightsRequest) {
  const erases = kind === "erasure";
  if (member.isMe) return t(erases ? "privacy.askedErasureMe" : "privacy.askedWithdrawalMe");
  if (submittedByMe) return t(erases ? "privacy.askedErasure" : "privacy.askedWithdrawal", { name: member.name });
  return t(erases ? "privacy.otherErasure" : "privacy.otherWithdrawal", { who: submittedByName ?? t("privacy.somebody"), name: member.name });
}

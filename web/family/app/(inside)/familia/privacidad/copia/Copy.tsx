"use client";

import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Loading, Staleness } from "@/components/inside/states";
import { RowButton, Section } from "@/components/inside/pieces";
import { Choose, Lines, PrivacyPage, Waiting } from "@/components/inside/privacy/pieces";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, Icon, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { capital } from "@/lib/health/describe";
import { ApiError } from "@/lib/http";
import { dayOnly } from "@/lib/payments/describe";
import { joinNames } from "@/lib/people";
import { privacyApi } from "@/lib/privacy/client";
import { copyOf, moment, weight, worthTelling } from "@/lib/privacy/describe";
import type { DataExport, Privacy } from "@/lib/privacy/types";
import { saveFile } from "@/lib/save-file";
import { SendId } from "@/lib/send-id";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/privacy/privacy.module.css";

const ALL = "all";
/** While one is being prepared, the screen looks again on its own. */
const LOOK_AGAIN = 4000;
const OWN: Partial<Record<string, MessageKey>> = { "too-many-requests": "copy.tooMany", "data-export-not-ready": "copy.notReady", "data-export-expired": "copy.expired", "not-found": "copy.expired" };
const said = (e: unknown): MessageKey => (e instanceof ApiError && OWN[e.code]) || errorMessage(e);

const load = async () => {
  const [privacy, copies] = await Promise.all([privacyApi.view(), privacyApi.copies()]);
  return { privacy, copies };
};

/** 44 · The copy: the ones there are, whose the next one is and what is in it. */
export function Copy() {
  const t = useT();
  const online = useOnline();
  const loaded = useLoaded("copies", load, { watch: true });
  const { data, reload, loading } = loaded;
  const [whose, setWhose] = useState(ALL);
  const id = useRef(new SendId()).current;
  const busy = useRef(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<MessageKey>();

  const copies = worthTelling(data?.copies ?? []);
  const preparing = copies.some((c) => c.status === "preparing");
  useEffect(() => {
    if (!preparing || loading) return;
    const again = setTimeout(reload, LOOK_AGAIN);
    return () => clearTimeout(again);
  }, [preparing, loading, reload]);

  const ask = async () => {
    if (busy.current) return;
    busy.current = true;
    setAsking(true);
    setError(undefined);
    const memberId = whose === ALL ? undefined : whose;
    try {
      await privacyApi.askCopy({ id: id.of(memberId ?? ALL), ...(memberId ? { memberId } : {}) });
      // Another one of the same is another copy.
      id.clear();
      reload();
      window.scrollTo(0, 0);
    } catch (e) {
      setError(said(e));
    }
    setAsking(false);
    busy.current = false;
  };

  return (
    <PrivacyPage
      title={t("copy.title")}
      intro={t("copy.intro")}
      busy={!data && loading}
      foot={data && (
        <>
          {error && <Notice>{t(error)}</Notice>}
          <Button center kind={preparing || !online ? "disabled" : "primary"} aria-busy={asking} onClick={() => void ask()}>
            {t(asking || preparing ? "copy.preparingNow" : copies.some((c) => c.status !== "failed") ? "copy.prepareAnother" : "copy.prepare")}
          </Button>
        </>
      )}
    >
      {!data ? (loaded.error !== undefined && !loading ? <Waiting loaded={loaded} /> : <Loading untitled />) : (
        <>
          <Staleness at={loaded.at} error={loaded.error} />
          {copies.length > 0 && (
            <section className={a.block} aria-label={t("copy.yours")}>
              {copies.map((c) => <Asked key={c.id} copy={c} hours={data.privacy.copyAvailableHours} onGone={reload} />)}
            </section>
          )}
          {!preparing && <WhoseCopy people={data.privacy.people} whose={whose} onWhose={setWhose} />}
          <Section title={t("copy.inside")}>
            <Lines lines={[{ icon: "document", text: t("copy.insideFiles") }, { icon: "eye", text: t("copy.insideRights") }, { icon: "lock", text: t("copy.insidePrivate") }]} />
          </Section>
        </>
      )}
    </PrivacyPage>
  );
}

function WhoseCopy({ people, whose, onWhose }: { people: Privacy["people"]; whose: string; onWhose: (v: string) => void }) {
  const t = useT();
  const locale = useLocale();
  // With one person, the only thing to choose would be to leave the account out.
  if (people.length < 2) return null;
  const everybody = [...people.map((p) => (p.isMe ? t("delete.myRecord") : p.name)), t("copy.account")];
  return (
    <Section title={t("copy.whose")}>
      <Choose
        label={t("copy.whoseLabel")}
        value={whose}
        onChange={onWhose}
        options={[{ value: ALL, title: t("copy.everybody"), help: capital(joinNames(locale, everybody), locale) }, ...people.map((p) => ({ value: p.id, title: copyOf(t, { member: p }) }))]}
      />
    </Section>
  );
}

function Asked({ copy, hours, onGone }: { copy: DataExport; hours: number; onGone: () => void }) {
  const t = useT();
  const locale = useLocale();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const download = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      saveFile(await privacyApi.download(copy.id), t("copy.fileName"));
    } catch (e) {
      setError(said(e));
      if (e instanceof ApiError && OWN[e.code]) onGone();
    }
    setSaving(false);
    busy.current = false;
  };
  if (copy.status === "preparing") return <div className={a.card} role="status"><p className={a.semibold}>{t("copy.preparing")}</p><p>{t("copy.preparingHelp")}</p></div>;
  if (copy.status === "failed") return <Notice live={false}>{t("copy.failed")}</Notice>;
  if (copy.status === "expired") {
    return (
      <div className={a.card}>
        <p className={a.semibold}>{t("copy.gone", { day: dayOnly(locale, copy.requestedAt) })}</p>
        <p>{t("copy.goneHelp", { hours })}</p>
        {error && <Notice>{t(error)}</Notice>}
      </div>
    );
  }
  const left = copy.filesLeftOut ?? 0;
  return (
    <>
      <RowButton
        plain={false}
        trailing="download"
        busy={saving}
        lead={<span aria-hidden="true" className={u.initial}><Icon name="document" size={24} /></span>}
        title={t(saving ? "common.busy" : "copy.download")}
        detail={[copyOf(t, copy), copy.size !== undefined && weight(locale, copy.size)].filter(Boolean).join(" · ")}
        onClick={() => void download()}
      />
      {error && <Notice>{t(error)}</Notice>}
      {left > 0 && <p>{t(left === 1 ? "copy.leftOutOne" : "copy.leftOutMany", { count: left })}</p>}
      {copy.expiresAt && <p className={s.small}>{t("copy.until", { moment: moment(t, locale, copy.expiresAt) })}</p>}
    </>
  );
}

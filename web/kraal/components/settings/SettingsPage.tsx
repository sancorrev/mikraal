"use client";

import { useState } from "react";
import { settings } from "@/lib/settings";
import { draftOf, rebased } from "@/lib/settings/draft";
import type { GroupSettings } from "@/lib/settings/types";
import { useResource } from "@/lib/use-resource";
import { DoneNotice } from "../DoneNotice";
import { KraalPage } from "../frame/KraalPage";
import { OnlyFor } from "../frame/OnlyFor";
import { Notice } from "../Notice";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { GroupEmail } from "./GroupEmail";
import { GroupLink } from "./GroupLink";
import { PublicProfile } from "./PublicProfile";
import { SettingsForm } from "./SettingsForm";

/** How families find the group, whether they can ask for a place, and how many there are. */
export function SettingsPage() {
  const t = useTexts();
  return (
    <KraalPage title={t("nav.settings")}>
      <OnlyFor destination="settings">
        <Loaded />
      </OnlyFor>
    </KraalPage>
  );
}

function Loaded() {
  const [resource, reload] = useResource(settings.current);
  return (
    <ResourceView resource={resource} onRetry={reload}>
      {(loaded) => <Settings loaded={loaded} />}
    </ResourceView>
  );
}

function Settings({ loaded }: { loaded: GroupSettings }) {
  const t = useTexts();
  /** What is saved, as far as is known here, and what is being changed over it. */
  const [{ base, draft }, setState] = useState(() => ({ base: loaded, draft: draftOf(loaded) }));
  const [done, setDone] = useState<string>();
  /** Whatever the server says now replaces what was known, without losing what is being changed. */
  const refresh = (latest: GroupSettings, text?: string) => {
    setState((before) => ({ base: latest, draft: rebased(before.draft, before.base, latest) }));
    setDone(text);
  };
  return (
    <div className="flex flex-col gap-6 desktop:gap-4">
      {!base.verified && (
        <Notice>
          <p>{t("settings.unverified")}</p>
        </Notice>
      )}
      <DoneNotice text={done} />
      <div className="grid items-start gap-8 desktop:grid-cols-[minmax(0,1fr)_24rem] desktop:gap-4">
        <SettingsForm
          base={base}
          draft={draft}
          onChange={(next) => {
            setState({ base, draft: next });
            setDone(undefined);
          }}
          onSaved={(latest) => refresh(latest, t("settings.saved"))}
          onOvertaken={refresh}
        />
        <div className="flex min-w-0 flex-col gap-6 desktop:gap-4">
          <GroupLink link={base.link} onRenewed={(latest) => refresh(latest, t("link.renewed"))} onOvertaken={refresh} />
          <GroupEmail />
          <PublicProfile profile={{ ...base.preview, enrollmentOpen: draft.enrollmentOpen }} visibility={draft.visibility} isVerified={base.verified} />
        </div>
      </div>
    </div>
  );
}

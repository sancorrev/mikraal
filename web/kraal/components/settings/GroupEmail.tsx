"use client";

import { Undo2 } from "lucide-react";
import { useState } from "react";
import { fullDate } from "@/lib/dates";
import { mailbox } from "@/lib/group-email";
import type { GroupMailbox, MailProvider } from "@/lib/group-email/types";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { ProblemText } from "../ProblemText";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusText } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

/** Which mailbox the group's mails leave from: mikraal's own, until the group connects theirs. */
export function GroupEmail() {
  const t = useTexts();
  const [account, reload] = useResource(mailbox.current);
  const [isLeaving, setIsLeaving] = useState(false);
  const [done, setDone] = useState<string>();
  return (
    <Section level={2} title={t("email.title")}>
      <DoneNotice text={done} />
      <ResourceView resource={account} onRetry={reload}>
        {(data) => <Account account={data} onDisconnect={() => setIsLeaving(true)} />}
      </ResourceView>
      <ReviewDialog isOpen={isLeaving} onOpenChange={setIsLeaving}>
        <DecisionForm
          title={t("email.disconnect.title")}
          description={t("email.disconnect.text")}
          confirmLabel={t("email.disconnect")}
          onConfirm={mailbox.disconnect}
          onDone={() => {
            setIsLeaving(false);
            setDone(t("email.disconnected"));
            reload();
          }}
        />
      </ReviewDialog>
    </Section>
  );
}

function Account({ account, onDisconnect }: { account: GroupMailbox; onDisconnect: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const { status, provider, address, connectedAt, disconnectedAt } = account;
  const providerName = provider && t(`email.provider.${provider}`);
  if (status === "connected") {
    return (
      <>
        <StatusText kind="done" label={t("email.connected")} />
        <Facts
          size="lines"
          facts={[
            ...(address ? [{ label: t("email.address"), value: address }] : []),
            ...(providerName ? [{ label: t("email.with"), value: providerName }] : []),
            ...(connectedAt ? [{ label: t("email.since"), value: fullDate(connectedAt, timeZone, locale) }] : []),
          ]}
        />
        <Button className="self-start" onClick={onDisconnect}>
          <Undo2 aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
          {t("email.disconnect")}
        </Button>
      </>
    );
  }
  if (status === "disconnected") {
    return (
      <>
        <StatusText kind="action" label={providerName ? t("email.stopped", { provider: providerName }) : t("email.stopped.any")} />
        <p>{disconnectedAt ? t("email.stopped.since", { date: fullDate(disconnectedAt, timeZone, locale) }) : t("email.stopped.text")}</p>
        <Providers account={account} again />
      </>
    );
  }
  return (
    <>
      <p>{t("email.none")}</p>
      <Providers account={account} />
    </>
  );
}

function Providers({ account: { providers }, again = false }: { account: GroupMailbox; again?: boolean }) {
  const t = useTexts();
  const connect = useAction((provider: MailProvider) => mailbox.connect(provider));
  if (providers.length === 0) return <p className="text-small text-ink-soft">{t("email.unavailable")}</p>;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {providers.map((provider) => (
          <Button key={provider} aria-disabled={connect.isBusy} onClick={() => void connect.run(provider)}>
            {t(again ? "email.connectAgain" : "email.connect", { provider: t(`email.provider.${provider}`) })}
          </Button>
        ))}
      </div>
      <p className="text-small text-ink-soft">{t("email.onlySend")}</p>
      <ProblemText problem={connect.problem} />
    </>
  );
}

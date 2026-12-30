"use client";

import { useState } from "react";
import { access } from "@/lib/access";
import { fullDate } from "@/lib/dates";
import { treasury } from "@/lib/payments";
import { readableIban } from "@/lib/payments/describe";
import { ACCOUNT, CHANGE_ACCOUNT, PAYMENTS } from "@/lib/payments/routes";
import type { TreasurySettings } from "@/lib/payments/types";
import { useResource } from "@/lib/use-resource";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { ChangeAccount } from "./ChangeAccount";
import { DiscountForm } from "./DiscountForm";

/** `isChanging`: back from signing in again, which is what the server asks for before it takes another account. */
export function AccountPage({ isChanging = false }: { isChanging?: boolean }) {
  const t = useTexts();
  const [settings, reload] = useResource(treasury.current);
  return (
    <KraalPage title={t("treasury.title")} trail={[{ label: t("nav.payments"), href: PAYMENTS }]}>
      <ResourceView resource={settings} onRetry={reload}>
        {(data) => <Loaded settings={data} isChanging={isChanging} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

function Loaded({ settings, isChanging, onChanged }: { settings: TreasurySettings; isChanging: boolean; onChanged: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const { account, siblingDiscount } = settings;
  const [asks, setAsks] = useState<"sign-in" | "account" | undefined>(isChanging ? "account" : undefined);
  const [done, setDone] = useState<string>();
  const close = () => {
    setAsks(undefined);
    // Loading this address again would open it without anybody asking.
    if (isChanging) window.history.replaceState(null, "", ACCOUNT);
  };
  return (
    <div className="flex max-w-reading-max flex-col gap-5 desktop:gap-4">
      <DoneNotice text={done} />
      <Section level={2} title={t("treasury.account.title")}>
        {account ? (
          <Facts
            facts={[
              { label: t("treasury.holder"), value: account.holder },
              { label: t("treasury.iban"), value: <span className="tabular-nums">{readableIban(account.iban)}</span> },
              { label: t("treasury.since"), value: fullDate(account.since, timeZone, locale) },
            ]}
          />
        ) : (
          <p className="text-ink-soft">{t("treasury.account.none")}</p>
        )}
        <Button size="sm" className="self-start compact:min-h-button" onClick={() => setAsks("sign-in")}>
          {t(account ? "treasury.account.change" : "treasury.account.add")}
        </Button>
      </Section>
      <DiscountForm key={`${siblingDiscount.twoPercent}-${siblingDiscount.threeOrMorePercent}`} discount={siblingDiscount} onSaved={() => {
        setDone(t("treasury.discount.saved"));
        onChanged();
      }} />
      <ReviewDialog isOpen={asks !== undefined} onOpenChange={close}>
        {asks === "account" ? (
          <ChangeAccount
            account={account}
            onDone={() => {
              close();
              setDone(t("treasury.changed"));
              onChanged();
            }}
            onSignInAgain={() => setAsks("sign-in")}
          />
        ) : (
          <SignInAgain />
        )}
      </ReviewDialog>
    </div>
  );
}

function SignInAgain() {
  const t = useTexts();
  return (
    <DecisionForm
      title={t("treasury.again.title")}
      description={t("treasury.again.text")}
      confirmLabel={t("treasury.again.confirm")}
      onConfirm={() => access.signIn(CHANGE_ACCOUNT)}
      onDone={() => undefined}
    />
  );
}

"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { asApiError, type ApiError } from "@/lib/api/errors";
import { mailbox } from "@/lib/group-email";
import { answerIn } from "@/lib/group-email/answer";
import type { GroupMailbox } from "@/lib/group-email/types";
import { errorKey } from "@/lib/i18n";
import { ROUTES } from "@/lib/navigation/routes";
import { KraalPage } from "../frame/KraalPage";
import { LoadingState } from "../states/LoadingState";
import { StateMessage } from "../states/StateMessage";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

type Outcome = { account: GroupMailbox } | { problem: ApiError } | "not-given";

/** Back from the provider of the mailbox. What it put in the address is used once and goes from it at once. */
export function EmailReturnPage() {
  const t = useTexts();
  const [outcome, setOutcome] = useState<Outcome>();
  const wasAsked = useRef(false);
  useEffect(() => {
    if (wasAsked.current) return;
    wasAsked.current = true;
    const answer = answerIn(location.search);
    window.history.replaceState(null, "", location.pathname);
    if (!answer) return setOutcome("not-given");
    mailbox.complete(answer).then(
      (account) => setOutcome({ account }),
      (error: unknown) => setOutcome({ problem: asApiError(error) }),
    );
  }, []);

  const said =
    outcome === undefined
      ? undefined
      : outcome === "not-given"
        ? { title: t("email.return.failed"), text: t("email.return.notGiven") }
        : "problem" in outcome
          ? { title: t("email.return.failed"), text: t(errorKey(outcome.problem)) }
          : { title: t("email.return.done"), text: outcome.account.address ? t("email.return.from", { address: outcome.account.address }) : t("email.return.yours") };
  return (
    <KraalPage title={t("email.title")} trail={[{ label: t("nav.settings"), href: ROUTES.settings }]}>
      {said ? (
        <Card>
          <StateMessage
            icon={Mail}
            role="status"
            {...said}
            action={
              <Button asChild variant="primary" size="lg">
                <Link href={ROUTES.settings}>{t("email.return.back")}</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <LoadingState rows={1} />
      )}
    </KraalPage>
  );
}

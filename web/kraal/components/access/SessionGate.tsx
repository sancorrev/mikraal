"use client";

import { access } from "@/lib/access";
import type { SessionEnd } from "@/lib/access/use-session-end";
import { useResource } from "@/lib/use-resource";
import { LoadingState } from "../states/LoadingState";
import { ProblemState } from "../states/ProblemState";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { Door } from "./Door";
import { SignInButton } from "./SignInButton";

/** In place of everything else when there is no session, or when nobody has used this tab for as long as one lasts. */
export function SessionGate({ end }: { end: SessionEnd }) {
  return end === "idle" ? <IdleGate /> : <SignInGate />;
}

/** It does not ask the server on its own: that would count as use. Whoever comes back presses. */
function IdleGate() {
  const t = useTexts();
  return (
    <Door title={t("access.idle.title")} text={t("access.idle.text")}>
      <ContinueButton />
    </Door>
  );
}

function SignInGate() {
  const t = useTexts();
  const [session, retry] = useResource(access.state);
  if (session.status === "loading") return <Waiting><LoadingState rows={1} /></Waiting>;
  if (session.status === "failed") return <Waiting><ProblemState problem={session.problem} onRetry={retry} /></Waiting>;
  // Meanwhile, somebody has signed in from another tab.
  if (session.data.isOpen) {
    return (
      <Door title={t("access.open.title")} text={t("access.open.text")}>
        <ContinueButton />
      </Door>
    );
  }
  const way = session.data.hasEnded ? "ended" : "welcome";
  return (
    <Door title={t(`access.${way}.title`)} text={t(`access.${way}.text`)}>
      <SignInButton size="door" />
    </Door>
  );
}

const Waiting = ({ children }: { children: React.ReactNode }) => (
  <main className="mx-auto max-w-reading-max p-4 desktop:py-16">{children}</main>
);

function ContinueButton() {
  const t = useTexts();
  return (
    <Button variant="primary" size="door" onClick={() => location.reload()}>
      {t("access.continue")}
    </Button>
  );
}

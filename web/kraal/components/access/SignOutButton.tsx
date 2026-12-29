"use client";

import { access } from "@/lib/access";
import { sessionWatch } from "@/lib/api";
import { useAction } from "@/lib/use-action";
import type { MessageKey } from "@/lib/i18n";
import { ProblemText } from "../ProblemText";
import { useTexts } from "../Texts";
import { Button, type ButtonProps } from "../ui/button";

/** Which sessions it closes: this browser's, or all of the account. */
export type SignOutScope = "here" | "everywhere";

const WAYS: Readonly<Record<SignOutScope, { label: MessageKey; close: () => Promise<void> }>> = {
  here: { label: "access.signOut", close: () => access.signOut() },
  everywhere: { label: "access.signOutEverywhere", close: () => access.signOutEverywhere() },
};

interface SignOutButtonProps extends Pick<ButtonProps, "variant" | "size" | "className"> {
  scope: SignOutScope;
}

export function SignOutButton({ scope, ...look }: SignOutButtonProps) {
  const t = useTexts();
  const { label, close } = WAYS[scope];
  const { isBusy, problem, run } = useAction(async () => {
    await close();
    // Everything loaded goes, here and in the other tabs, and the address too: nobody else comes back to it.
    sessionWatch.sessionOver();
    location.replace("/");
  });
  return (
    <>
      <ProblemText problem={problem} />
      <Button {...look} aria-disabled={isBusy} onClick={() => void run()}>
        {t(isBusy ? "common.busy" : label)}
      </Button>
    </>
  );
}

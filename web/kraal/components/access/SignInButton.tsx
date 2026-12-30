"use client";

import { access } from "@/lib/access";
import { returnPath } from "@/lib/access/return-path";
import { useAction } from "@/lib/use-action";
import { ProblemText } from "../ProblemText";
import { useTexts } from "../Texts";
import { Button, type ButtonProps } from "../ui/button";

/** To the provider's pages, and back to the page being looked at. */
export function SignInButton({ size = "lg" }: Pick<ButtonProps, "size">) {
  const t = useTexts();
  const { isBusy, problem, run } = useAction(() => access.signIn(returnPath(location.pathname)));
  return (
    <div className="flex flex-col items-start gap-4">
      <ProblemText problem={problem} />
      <Button variant="primary" size={size} aria-disabled={isBusy} onClick={() => void run()}>
        {t(isBusy ? "common.busy" : "access.signIn")}
      </Button>
    </div>
  );
}

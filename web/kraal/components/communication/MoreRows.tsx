import type { Pages } from "@/lib/use-pages";
import { ProblemText } from "../ProblemText";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

/** The next page of a list, when there is one. */
export function MoreRows({ hasMore, more }: Pick<Pages<unknown, unknown>, "hasMore" | "more">) {
  const t = useTexts();
  if (!hasMore) return null;
  return (
    <div className="flex flex-col items-start gap-2">
      <Button aria-disabled={more.isBusy} onClick={() => void more.run()}>
        {t(more.isBusy ? "common.busy" : "comms.more")}
      </Button>
      <ProblemText problem={more.problem} />
    </div>
  );
}

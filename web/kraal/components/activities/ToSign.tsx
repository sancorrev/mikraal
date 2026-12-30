import { activities } from "@/lib/activities";
import type { Activity, Signups } from "@/lib/activities/types";
import { useAction } from "@/lib/use-action";
import { Notice } from "../Notice";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { meanwhile, reasonOf } from "./meanwhile";

interface ToSignProps {
  activity: Activity;
  signups: Signups;
  onReminded: (text: string) => void;
}

/**
 * The signatures that are missing, and reminding whoever has to give them. The server says how many families there are
 * left to remind today, and only to whoever can; to the rest, the table already says who lacks it.
 */
export function ToSign({ activity: { id, title }, signups: { summary, reminder }, onReminded }: ToSignProps) {
  const t = useTexts();
  const { isBusy, problem, run } = useAction(async () => {
    let reached = 0;
    await meanwhile(t, async () => void (reached = (await activities.remind(id)).reminded));
    const families = reminder?.families ?? 0;
    onReminded(
      reached === 0
        ? t("activities.remind.already")
        : t(families === 1 ? "activities.remind.done.one" : "activities.remind.done.many", { count: families, title }),
    );
    // The button goes away with what it was for.
    document.getElementById("content")?.focus();
  });
  if (!reminder || reminder.families === 0 || summary.toSign === 0) return null;
  return (
    <Notice
      tone="attention"
      action={
        <Button size="sm" aria-disabled={isBusy} onClick={() => void run()}>
          {isBusy ? t("common.busy") : t(reminder.families === 1 ? "activities.remind.one" : "activities.remind.many", { count: reminder.families })}
        </Button>
      }
    >
      <p>{summary.toSign === 1 ? t("activities.toSign.one") : t("activities.toSign.many", { count: summary.toSign })}</p>
      {problem !== undefined && <p role="alert">{reasonOf(t, problem)}</p>}
    </Notice>
  );
}

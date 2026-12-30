import Link from "next/link";
import { fullDate } from "@/lib/dates";
import { periods } from "@/lib/periods";
import { periodHref } from "@/lib/periods/routes";
import type { Period } from "@/lib/periods/types";
import { useResource } from "@/lib/use-resource";
import { useFrame } from "../frame/FrameContext";
import { Meter } from "../Meter";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

/** How the review of the data that is open goes. */
export function ReviewPanel() {
  const t = useTexts();
  const [all, reload] = useResource(periods.list);
  return (
    <Section level={2} title={t("periods.title")}>
      <ResourceView resource={all} onRetry={reload}>
        {(data) => {
          const current = data.find(({ open }) => open);
          return current ? <Review period={current} /> : <p className="text-ink-soft">{t("home.review.none")}</p>;
        }}
      </ResourceView>
    </Section>
  );
}

function Review({ period: { id, deadline, responded, pending } }: { period: Period }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const total = responded + pending;
  return (
    <>
      <p>{t("periods.current", { date: fullDate(deadline, timeZone, locale), responded, total })}</p>
      <Meter value={responded} max={total} tone="settled" />
      <Button asChild size="sm" className="self-start">
        <Link href={periodHref(id)}>{t("periods.seeWho")}</Link>
      </Button>
    </>
  );
}

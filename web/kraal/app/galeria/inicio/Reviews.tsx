import Link from "next/link";
import { useFrame } from "@/components/frame/FrameContext";
import { Section } from "@/components/Section";
import { ResourceView } from "@/components/states/ResourceView";
import { useTexts, useTextsLocale } from "@/components/Texts";
import { Button } from "@/components/ui/button";
import { fullDate } from "@/lib/dates";
import { periods } from "@/lib/periods";
import { periodHref } from "@/lib/periods/routes";
import type { Period } from "@/lib/periods/types";
import { useResource } from "@/lib/use-resource";
import { Meter } from "./Meter";
import { TEXTS } from "./texts";

/** How the review of the data that is open goes: from the server, like the requests that wait. */
export function Reviews() {
  const [all, reload] = useResource(periods.list);
  return (
    <Section level={2} title={TEXTS.review}>
      <ResourceView resource={all} onRetry={reload}>
        {(data) => {
          const current = data.find(({ open }) => open);
          return current ? <Review period={current} /> : <p className="text-ink-soft">{TEXTS.noReview}</p>;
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

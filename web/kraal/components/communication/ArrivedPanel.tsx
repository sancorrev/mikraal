import { members } from "@/lib/counts";
import { Facts, type Fact } from "../Facts";
import { Section } from "../Section";
import { useTexts } from "../Texts";

interface ArrivedPanelProps {
  /** «58 personas de 41 familias». */
  sentTo: string;
  delivered: number;
  inProgress: number;
  undelivered: number;
  membersNotReached: number;
}

/** How the message that says there is something to read has gone. What it is about is in the app in any case. */
export function ArrivedPanel({ sentTo, delivered, inProgress, undelivered, membersNotReached }: ArrivedPanelProps) {
  const t = useTexts();
  const facts: Fact[] = [{ label: t("arrived.sentTo"), value: sentTo }, { label: t("arrived.delivered"), value: delivered }];
  if (inProgress > 0) facts.push({ label: t("arrived.inProgress"), value: inProgress });
  if (undelivered > 0) facts.push({ label: t("arrived.undelivered"), value: t("arrived.undelivered.still", { count: undelivered }) });
  if (membersNotReached > 0) facts.push({ label: t("arrived.nobody"), value: t("arrived.nobody.text", { members: members(t, membersNotReached) }) });
  return (
    <Section level={2} title={t("arrived.title")}>
      <Facts size="lines" facts={facts} />
    </Section>
  );
}

import { CalendarOff } from "lucide-react";
import type { Round } from "@/lib/rounds/types";
import { StateMessage } from "../states/StateMessage";
import { useTexts } from "../Texts";
import { Card } from "../ui/card";

/** A round that cannot be prepared any more, and why. */
export function RoundOver({ round: { status } }: { round: Pick<Round, "status"> }) {
  const t = useTexts();
  return (
    <Card>
      <StateMessage icon={CalendarOff} title={t(`rounds.over.${status}`)} text={t("rounds.over.text")} />
    </Card>
  );
}

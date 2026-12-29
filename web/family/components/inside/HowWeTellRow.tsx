"use client";

import { useT } from "@/components/Locale";
import { PREFERENCES } from "@/lib/notifications/places";
import { Row, RowIcon } from "./pieces";
import { usePhone } from "./usePhone";

/** The way to «Cómo te avisamos», from Avisos and from «Tu cuenta». */
export function HowWeTellRow() {
  const t = useT();
  const { state } = usePhone();
  const noPush = state === "no-key" || state === "unsupported";
  return <Row plain href={PREFERENCES} lead={<RowIcon low name="bell" />} title={t("notifications.title")} detail={t(noPush ? "notifications.email" : "notifications.both")} />;
}

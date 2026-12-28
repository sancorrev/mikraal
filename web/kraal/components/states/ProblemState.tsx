"use client";

import { CircleAlert, LogIn, WifiOff, type LucideIcon } from "lucide-react";
import { accessNeed } from "@/lib/api/access-need";
import type { ApiError } from "@/lib/api/errors";
import { errorKey, type MessageKey } from "@/lib/i18n";
import { AccessAction } from "../access/AccessAction";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { StateMessage } from "./StateMessage";

function look(problem: ApiError): { icon: LucideIcon; title: MessageKey } {
  if (accessNeed(problem)) return { icon: LogIn, title: "problem.access.title" };
  if (problem.code === "offline") return { icon: WifiOff, title: "problem.offline.title" };
  return { icon: CircleAlert, title: "problem.title" };
}

/** Something could not be loaded: the connection, an error, or a session that is over. */
export function ProblemState({ problem, onRetry }: { problem: ApiError; onRetry: () => void }) {
  const t = useTexts();
  const { icon, title } = look(problem);
  const need = accessNeed(problem);
  return (
    <StateMessage
      role="alert"
      icon={icon}
      title={t(title)}
      text={t(errorKey(problem))}
      action={need ? <AccessAction need={need} /> : <Button variant="primary" onClick={onRetry}>{t("common.retry")}</Button>}
    />
  );
}

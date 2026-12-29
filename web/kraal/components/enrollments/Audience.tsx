"use client";

import { Lock, Send, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { useTexts } from "../Texts";

/**
 * Who reads what is inside: lilac and sent for what goes to the family, grey and with a lock for what never leaves
 * the kraal. Icon, words and colour, in the form and in what is read later, so that nobody takes one for the other.
 */
interface AudienceProps {
  children: React.ReactNode;
}

export function FamilyBlock({ children }: AudienceProps) {
  const t = useTexts();
  return (
    <Block icon={Send} title={t("audience.family.title")} text={t("audience.family.text")} className="bg-brand-soft [--ink-soft:var(--ink)]">
      {children}
    </Block>
  );
}

export function KraalOnlyBlock({ children }: AudienceProps) {
  const t = useTexts();
  return (
    <Block icon={Lock} title={t("audience.kraal.title")} text={t("audience.kraal.text")} className="bg-muted">
      {children}
    </Block>
  );
}

interface BlockProps extends AudienceProps {
  icon: LucideIcon;
  title: string;
  text: string;
  className: string;
}

function Block({ icon: Icon, title, text, className, children }: BlockProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} className={cn("flex flex-col gap-3 rounded-card p-4", className)}>
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
        <div className="flex flex-col">
          <p id={`${id}-title`} className="text-strong">{title}</p>
          <p id={`${id}-text`} className="text-small">{text}</p>
        </div>
      </div>
      {/* On grey or lilac, a grey field would not be seen. */}
      <div className="[--muted:var(--surface)]">{children}</div>
    </div>
  );
}

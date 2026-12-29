import { FilePlus, ListChecks, Mail, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useFrame } from "@/components/frame/FrameContext";
import { Section } from "@/components/Section";
import { useTexts } from "@/components/Texts";
import { NEW_TYPE } from "@/lib/document-types/routes";
import { ROUTES } from "@/lib/navigation/routes";
import { NEW_PERIOD } from "@/lib/periods/routes";
import { TEXTS } from "./texts";

/** The way to what is done most, if this person may. */
export function Shortcuts({ manages }: { manages: boolean }) {
  const t = useTexts();
  const { destinations } = useFrame();
  const shortcuts: { href: string; label: string; icon: LucideIcon; isOffered: boolean }[] = [
    { href: ROUTES.roster, label: TEXTS.search, icon: Search, isOffered: destinations.some(({ id }) => id === "roster") },
    { href: ROUTES.families, label: TEXTS.invite, icon: Mail, isOffered: manages },
    { href: NEW_PERIOD, label: t("periods.new"), icon: ListChecks, isOffered: manages },
    { href: NEW_TYPE, label: t("types.new"), icon: FilePlus, isOffered: manages },
  ];
  return (
    <Section level={2} title={TEXTS.shortcuts}>
      <ul className="-mx-2 -mb-2 flex flex-col">
        {shortcuts
          .filter(({ isOffered }) => isOffered)
          .map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="flex min-h-control items-center gap-3 rounded-control px-2 py-1 transition-state hover:bg-muted">
                <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft compact:size-icon-sm" />
                {label}
              </Link>
            </li>
          ))}
      </ul>
    </Section>
  );
}

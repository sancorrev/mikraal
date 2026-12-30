import { FilePlus, ListChecks, Mail, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { NEW_TYPE } from "@/lib/document-types/routes";
import { ROUTES } from "@/lib/navigation/routes";
import { NEW_PERIOD } from "@/lib/periods/routes";
import { useFrame } from "../frame/FrameContext";
import { Section } from "../Section";
import { useTexts } from "../Texts";

/** The way to what is done most, if this person may. */
export function Shortcuts({ manages }: { manages: boolean }) {
  const t = useTexts();
  const { destinations } = useFrame();
  const shortcuts: { href: string; label: string; icon: LucideIcon; isOffered: boolean }[] = [
    { href: ROUTES.roster, label: t("home.shortcuts.search"), icon: Search, isOffered: destinations.some(({ id }) => id === "roster") },
    { href: ROUTES.families, label: t("home.shortcuts.invite"), icon: Mail, isOffered: manages },
    { href: NEW_PERIOD, label: t("periods.new"), icon: ListChecks, isOffered: manages },
    { href: NEW_TYPE, label: t("types.new"), icon: FilePlus, isOffered: manages },
  ];
  const offered = shortcuts.filter(({ isOffered }) => isOffered);
  if (offered.length === 0) return null;
  return (
    <Section level={2} title={t("home.shortcuts")}>
      <ul className="-mx-2 -mb-2 flex flex-col">
        {offered.map(({ href, label, icon: Icon }) => (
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

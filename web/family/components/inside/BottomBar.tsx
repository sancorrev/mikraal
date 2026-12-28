"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/Locale";
import { Icon, type IconName } from "@/components/ui";
import type { MessageKey } from "@mikraal/common/i18n";
import s from "./inside.module.css";

/** Calendar, payments and notices come with their packages. */
const PLACES: readonly { href: string; label: MessageKey; icon: IconName }[] = [
  { href: "/inicio", label: "nav.home", icon: "home" },
  { href: "/familia", label: "nav.family", icon: "people" },
];

/** The two places of the app. A child's record and documents are inside Familia. */
export function BottomBar() {
  const t = useT();
  const path = usePathname();
  return (
    <nav className={s.bar} aria-label={t("nav.label")}>
      {PLACES.map((p) => (
        <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : path.startsWith(`${p.href}/`) ? "true" : undefined}>
          <Icon name={p.icon} />
          <span>{t(p.label)}</span>
        </Link>
      ))}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/Locale";
import { Icon, type IconName } from "@/components/ui";
import type { MessageKey } from "@mikraal/common/i18n";
import { useInside } from "./InsideProvider";
import s from "./inside.module.css";

interface Place {
  href: string;
  label: MessageKey;
  icon: IconName;
}

/** Calendar, payments and notices come with their packages. */
const HOME: Place = { href: "/inicio", label: "nav.home", icon: "home" };
const FAMILY: Place = { href: "/familia", label: "nav.family", icon: "people" };
const MY_RECORD: Place = { href: "/familia", label: "nav.myRecord", icon: "person" };

/** The two places of the app. A child's record and documents are inside Familia, which is «Mi ficha» for whoever only has their own. */
export function BottomBar() {
  const t = useT();
  const path = usePathname();
  const { onlyMe } = useInside();
  return (
    <nav className={s.bar} aria-label={t("nav.label")}>
      {[HOME, onlyMe ? MY_RECORD : FAMILY].map((p) => (
        <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : path.startsWith(`${p.href}/`) ? "true" : undefined}>
          <Icon name={p.icon} />
          <span>{t(p.label)}</span>
        </Link>
      ))}
    </nav>
  );
}

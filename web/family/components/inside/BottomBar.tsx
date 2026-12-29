"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/Locale";
import { Icon, type IconName } from "@/components/ui";
import { NOTICES } from "@/lib/notices/places";
import type { MessageKey } from "@mikraal/common/i18n";
import { useInside } from "./InsideProvider";
import { useUnreadCount } from "./Unread";
import s from "./inside.module.css";

interface Place {
  href: string;
  label: MessageKey;
  icon: IconName;
}

/** Calendar and payments come with their packages. */
const HOME: Place = { href: "/inicio", label: "nav.home", icon: "home" };
const BOARD: Place = { href: NOTICES, label: "nav.notices", icon: "megaphone" };
const FAMILY: Place = { href: "/familia", label: "nav.family", icon: "people" };
const MY_RECORD: Place = { href: "/familia", label: "nav.myRecord", icon: "person" };
/** These two already ask the server for the number. */
const TELL = [HOME.href, NOTICES];

/** The three places of the app. A child's record and documents are inside Familia, which is «Mi ficha» for whoever only has their own. */
export function BottomBar() {
  const t = useT();
  const path = usePathname();
  const { onlyMe, group } = useInside();
  const unread = useUnreadCount(Boolean(group) && !TELL.includes(path));
  return (
    <nav className={s.bar} aria-label={t("nav.label")}>
      {[HOME, BOARD, onlyMe ? MY_RECORD : FAMILY].map((p) => {
        const count = p === BOARD ? unread : undefined;
        const said = count ? `${t(p.label)}, ${t("nav.unread", { count })}` : undefined;
        return (
          <Link key={p.href} href={p.href} aria-label={said} aria-current={path === p.href ? "page" : path.startsWith(`${p.href}/`) ? "true" : undefined}>
            <span className={s.barIcon}>
              <Icon name={p.icon} />
              {/* Drawn, not written: the link's name already says it, with its words. */}
              {count ? <b aria-hidden="true" className={s.barCount} data-count={count > 99 ? "99+" : count} /> : null}
            </span>
            <span>{t(p.label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

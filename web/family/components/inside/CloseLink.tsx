"use client";

import type { MouseEvent } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Icon, uiStyles } from "@/components/ui";
import { useStepNav } from "@/lib/step-nav";

const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * The cross of 18, 19 and 22, or an arrow: a real link that goes back to where the person was, or to `href` if they came
 * from outside. `label` names a place in particular, and then it always leads there: to `also`, if that is the way it is
 * seen by whoever came from it.
 */
export function CloseLink({ href, onLight, back, label, also }: { href: string; onLight?: boolean; back?: boolean; label?: MessageKey; also?: string }) {
  const t = useT();
  const nav = useStepNav();
  return (
    <a
      href={href}
      aria-label={t(label ?? (back ? "common.back" : "sign.close"))}
      className={[uiStyles.square, onLight ? uiStyles.squareWhite : ""].join(" ")}
      onClick={(e) => {
        if (!plain(e)) return;
        e.preventDefault();
        if (label) nav.land(href, also);
        else nav.leave(href);
      }}
    >
      <Icon name={back ? "chevronLeft" : "close"} />
    </a>
  );
}

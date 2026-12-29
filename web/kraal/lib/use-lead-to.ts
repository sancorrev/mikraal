"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Leads to a page as soon as it is known which one, unless the person has already chosen another: theirs may still be on
 * its way, and arriving somewhere else would undo what they did.
 */
export function useLeadTo(href: string | undefined) {
  const router = useRouter();
  const hasChosen = useRef(false);
  useEffect(() => {
    // `Link` takes over the clicks that stay in this tab, and only those.
    const notice = (event: MouseEvent) => {
      if (event.defaultPrevented && event.target instanceof Element && event.target.closest("a[href]")) hasChosen.current = true;
    };
    window.addEventListener("click", notice);
    return () => window.removeEventListener("click", notice);
  }, []);
  useEffect(() => {
    if (href && !hasChosen.current) router.replace(href);
  }, [router, href]);
}

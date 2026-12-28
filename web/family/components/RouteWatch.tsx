"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { listenForInstall } from "@/lib/install";
import { routeChanged } from "@/lib/step-nav";

/**
 * Tells the step navigation that the new page is on screen, so the slide can start. It also keeps the browser's
 * offer to install, which only 14 shows.
 */
export function RouteWatch() {
  const pathname = usePathname();
  useLayoutEffect(() => routeChanged(pathname), [pathname]);
  useEffect(() => listenForInstall(), []);
  return null;
}

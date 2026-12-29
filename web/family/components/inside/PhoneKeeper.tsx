"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { isInstalled, isIphone } from "@/lib/install";
import { nowAsked, phone, wasAsked } from "@/lib/notifications";
import { ACTIVATE } from "@/lib/notifications/places";
import { useInside } from "./InsideProvider";

/**
 * Renews this phone each time the app opens. And, on an iPhone that has just added the app to its screen because 34 told
 * them to, shows the question it promised: once, and the browser asks nothing until «Activar».
 */
export function PhoneKeeper() {
  const { account } = useInside();
  const router = useRouter();
  const atHome = usePathname() === "/inicio";
  useEffect(() => void phone.renew(account.id).catch(() => undefined), [account.id]);
  useEffect(() => {
    if (!atHome || !isIphone() || !isInstalled() || wasAsked()) return;
    let live = true;
    void phone.state(account.id).then((state) => {
      if (!live || state !== "off") return;
      nowAsked();
      router.push(ACTIVATE);
    }, () => undefined);
    return () => {
      live = false;
    };
  }, [atHome, account.id, router]);
  return null;
}

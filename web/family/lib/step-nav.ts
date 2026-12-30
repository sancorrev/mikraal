"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { flushSync } from "react-dom";

/**
 * Moving between the steps of the application: a sideways slide of 280 ms (guia-app.md), done with the
 * browser's View Transitions. With «reduce motion», or a browser without them, the change is direct.
 */

let arrived: (() => void) | undefined;
/** Paths visited in this tab, to know whether «back» is the previous page or a new one. */
const visited: string[] = [];

/** Called by RouteWatch each time the page changes. */
export function routeChanged(pathname: string) {
  if (visited[visited.length - 2] === pathname) visited.pop();
  else if (visited[visited.length - 1] !== pathname) visited.push(pathname);
  arrived?.();
  arrived = undefined;
}

/** Whether the previous page of this tab is one of the app's places, and not signing in or an address opened from outside. */
const cameFromInside = () => /^\/(inicio|avisos|calendario|familia|firmar|entregar|revisar|renovar|invitaciones|pagos)(\/|$)/.test(visited[visited.length - 2] ?? "");

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> };
};

function slide(direction: "forward" | "back", navigate: () => void) {
  const doc = document as ViewTransitionDocument;
  if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    navigate();
    return;
  }
  const root = document.documentElement;
  root.dataset.step = direction;
  const transition = doc.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        arrived = resolve;
        navigate();
        // Never keep the screen frozen if the page takes long to come.
        setTimeout(resolve, 600);
      }),
  );
  transition.finished.finally(() => delete root.dataset.step).catch(() => undefined);
}

/** The same slide between two steps of one page, that are not in the address. */
function change(direction: "forward" | "back", update: () => void) {
  const doc = document as ViewTransitionDocument;
  if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  const root = document.documentElement;
  root.dataset.step = direction;
  const transition = doc.startViewTransition(async () => flushSync(update));
  transition.finished.finally(() => delete root.dataset.step).catch(() => undefined);
}

/** The next page takes the place of this one, also in what is known to be behind. */
function replaced(navigate: () => void) {
  visited.pop();
  navigate();
}

const pathOf = (href: string) => href.split(/[?#]/)[0]!;

export function useStepNav() {
  const router = useRouter();
  return useMemo(
    () => ({
      forward: (href: string) => slide("forward", () => router.push(href)),
      /** To the previous step: the browser's own «back» if that is where it leads, so history does not grow. */
      back: (href: string) =>
        slide("back", () => (visited[visited.length - 2] === pathOf(href) ? router.back() : router.push(href))),
      /** Closing something opened from several places: to where the person was, or to [href] if they came from outside. */
      leave: (href: string) => (cameFromInside() ? router.back() : replaced(() => router.replace(href))),
      /** To a page in particular, that takes the place of this one: with the browser's own «back» if that, or `other`, is where it leads. */
      land: (href: string, other?: string) => {
        const before = visited[visited.length - 2];
        // Without a page before, there is no «back» inside the app.
        if (before !== undefined && (before === pathOf(href) || before === other)) router.back();
        else replaced(() => router.replace(href));
      },
      change,
      /** Without leaving the page in history (14: there is no going back to the form). */
      replace: (href: string, direction: "forward" | "back" = "forward") => slide(direction, () => replaced(() => router.replace(href))),
    }),
    [router],
  );
}

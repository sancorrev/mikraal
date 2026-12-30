"use client";

/**
 * Offering to install the app (package 01): only when it adds something, after sending an application, never on
 * entering. Chromium announces it can install with `beforeinstallprompt`, which may come before that screen, so
 * it is kept from the start. Safari on the iPhone has no such event: there it gets its own instructions.
 */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let pending: InstallEvent | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function listenForInstall() {
  const onPrompt = (e: Event) => {
    e.preventDefault();
    pending = e as InstallEvent;
    notify();
  };
  const onInstalled = () => {
    pending = undefined;
    notify();
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export type InstallWay = "prompt" | "iphone" | "none";

export const isInstalled = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** An iPhone, an iPad or a Mac: their calendar opens a `webcal:` link. */
export const hasAppleCalendar = () => isIphone() || /Mac/.test(navigator.platform);

export function installWay(): InstallWay {
  if (isInstalled()) return "none";
  if (pending) return "prompt";
  return isIphone() ? "iphone" : "none";
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function install() {
  const event = pending;
  if (!event) return;
  pending = undefined;
  await event.prompt();
  await event.userChoice.catch(() => undefined);
  notify();
}

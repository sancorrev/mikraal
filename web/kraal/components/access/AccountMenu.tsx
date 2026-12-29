"use client";

import { ChevronsUpDown } from "lucide-react";
import { useId } from "react";
import { useTexts } from "../Texts";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { SignOutButton } from "./SignOutButton";

/** Who is working, at the foot of the navigation: it opens the ways to close the session. */
export function AccountMenu({ children }: { children: React.ReactNode }) {
  const t = useTexts();
  const id = useId();
  return (
    <Popover>
      <PopoverTrigger className="mt-auto flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left transition-state hover:bg-muted focus-visible:-outline-offset-2">
        {children}
        <span className="sr-only">{t("access.account")}</span>
        <ChevronsUpDown aria-hidden="true" strokeWidth={1.75} className="ml-auto size-icon-md shrink-0" />
      </PopoverTrigger>
      <PopoverContent align="start" aria-labelledby={id} className="flex max-w-sidebar-width flex-col gap-3">
        <h2 id={id} className="text-strong">
          {t("access.account")}
        </h2>
        <p className="text-small">{t("access.signOut.alsoFamily")}</p>
        <SignOutButton scope="here" variant="primary" />
        <SignOutButton scope="everywhere" />
      </PopoverContent>
    </Popover>
  );
}

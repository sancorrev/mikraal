"use client";

import { Menu, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "../ui/sheet";
import { Navigation } from "./Navigation";

/** Below 1200 px, the same navigation behind a button. */
export function NavigationMenu({ className }: { className?: string }) {
  const t = useTexts();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button className={cn("min-w-control px-3 tablet:px-4", className)}>
          <Menu aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
          {/* On a phone, only the icon: there the bell and the main action also have to fit. */}
          <span className="sr-only tablet:not-sr-only">{t("nav.menu")}</span>
        </Button>
      </SheetTrigger>
      <SheetContent>
        <div className="flex min-h-full flex-col">
          <div className="flex items-center justify-between gap-3 p-4 pb-0 pl-5">
            <SheetTitle className="text-heading">{t("nav.menu")}</SheetTitle>
            <SheetClose asChild>
              <Button variant="plain" size="icon" aria-label={t("common.close")}>
                <X aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
              </Button>
            </SheetClose>
          </div>
          <Navigation className="min-h-0 grow" onNavigate={() => setIsOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

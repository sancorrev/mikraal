"use client";

import { useRef } from "react";
import { Dialog, DialogContent } from "../ui/dialog";

interface ReviewDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  children: React.ReactNode;
}

/** The dialog of a decision. Its content is mounted each time: it never opens with what was written for another one. */
export function ReviewDialog({ isOpen, onOpenChange, children }: ReviewDialogProps) {
  const returnTo = useRef<(Element | null | undefined)[]>([]);
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={() => {
          const opener = document.activeElement;
          returnTo.current = [opener, opener?.closest('[tabindex="-1"]')];
        }}
        onCloseAutoFocus={() => {
          // Back to the button that opened it. If it went away with what was resolved, to what was around it:
          // in the tray, the detail that has just opened.
          const target = returnTo.current.find((element) => element?.isConnected);
          if (target instanceof HTMLElement) target.focus();
        }}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

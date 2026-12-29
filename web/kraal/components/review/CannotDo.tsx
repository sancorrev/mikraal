"use client";

import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { DialogClose, DialogDescription, DialogFooter, DialogTitle } from "../ui/dialog";

/** The dialog of an action that cannot be done with what is chosen: only why. */
export function CannotDo({ title, text }: { title: string; text: string }) {
  const t = useTexts();
  return (
    <>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{text}</DialogDescription>
      <DialogFooter>
        <DialogClose asChild>
          <Button size="lg">{t("common.close")}</Button>
        </DialogClose>
      </DialogFooter>
    </>
  );
}

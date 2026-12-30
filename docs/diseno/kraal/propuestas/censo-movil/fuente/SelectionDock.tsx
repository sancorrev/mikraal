import { CircleCheck, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

interface SelectionDockProps {
  proposal: "list" | "cards";
  /** What can be done with whoever is chosen. Without it, the dock is not there. */
  choosing?: { count: number; action: React.ReactNode; onLeave: () => void; leaveLabel: string };
  /** What has just been done, in the same place where it was asked for. */
  done?: { text: string; onClose: () => void };
}

/** Under the thumb and always in view, however far down the list somebody is. Nothing in the list moves for it. */
export function SelectionDock({ proposal, choosing, done }: SelectionDockProps) {
  const isList = proposal === "list";
  const dock = useRef<HTMLDivElement>(null);

  // Whoever moves with the keyboard never lands behind it.
  useEffect(() => {
    const page = document.documentElement;
    const observer = new ResizeObserver(([entry]) => {
      page.style.scrollPaddingBottom = `${entry!.target.getBoundingClientRect().height}px`;
    });
    observer.observe(dock.current!);
    return () => {
      observer.disconnect();
      page.style.scrollPaddingBottom = "";
    };
  }, []);

  return (
    <div ref={dock} className={cn("pointer-events-none fixed inset-x-0 bottom-0 z-40 *:pointer-events-auto", !isList && "p-3")}>
      <div role="status" className="empty:hidden">
        {done && (
          <div className={cn("animate-appear flex items-center gap-3 bg-settled py-2 pr-2 pl-4 shadow-float", !isList && "rounded-card")}>
            <CircleCheck aria-hidden="true" strokeWidth={2} className="size-icon-md shrink-0 text-settled-ink" />
            <p className="min-w-0 flex-1 text-small wrap-anywhere">{done.text}</p>
            <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={done.onClose}>
              <X aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
            </Button>
          </div>
        )}
      </div>
      {choosing && (
        <div
          role="group"
          aria-label="Acciones para la selección"
          className={cn(
            "animate-appear flex flex-wrap items-center gap-1 py-2 pr-4 pl-2 shadow-float",
            isList ? "border-t border-line bg-surface" : "rounded-card bg-brand pr-2 text-on-brand",
          )}
        >
          <Button variant="ghost" size="icon" aria-label={choosing.leaveLabel} onClick={choosing.onLeave} className={cn(!isList && "text-on-brand hover:bg-brand-strong")}>
            <X aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
          </Button>
          <p role="status" className="min-w-0 flex-1 basis-1/4 text-small-strong">
            {choosing.count === 0 ? "Nadie seleccionado" : choosing.count === 1 ? "1 seleccionado" : `${choosing.count} seleccionados`}
          </p>
          <span className={cn("contents", isList ? "[&>button:not([aria-disabled=true])]:border-transparent [&>button:not([aria-disabled=true])]:bg-brand [&>button:not([aria-disabled=true])]:text-on-brand" : "[&>button]:border-transparent [&>button]:bg-on-brand [&>button]:text-brand-strong")}>
            {choosing.action}
          </span>
        </div>
      )}
    </div>
  );
}

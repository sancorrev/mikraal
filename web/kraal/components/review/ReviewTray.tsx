"use client";

import { ArrowLeft, ListChecks } from "lucide-react";
import { Fragment, useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";
import { StateMessage } from "../states/StateMessage";
import { StatusChip, type Status } from "../StatusChip";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

/** A row of the tray. Fixed on purpose: names and dates only, never anything about anybody's health. */
export interface TrayItem {
  id: string;
  title: string;
  /** «Tropa · tarjeta sanitaria». */
  subtitle: string;
  /** When it was sent, «lun 2 nov». */
  when: string;
  marks?: readonly Status[];
}

/** Some of the rows, under their own heading: «Tropa · 24 de 24 plazas». */
export interface TrayGroup {
  id: string;
  title?: string;
  note?: string;
  items: readonly TrayItem[];
}

interface ReviewTrayProps {
  /** What the tray lists: «Solicitudes por revisar». */
  label: string;
  /** In the order they are attended: inside each group, the oldest first. */
  groups: readonly TrayGroup[];
  openId: string | undefined;
  onOpen: (id: string | undefined) => void;
  /** The detail of the one that is open. It may not be in the list: somebody else has just resolved it. */
  children: React.ReactNode;
}

/**
 * List on the left and detail on the right. On a narrow screen only one of them is in view, and going back returns
 * to the row that was open.
 */
export function ReviewTray({ label, groups, openId, onOpen, children }: ReviewTrayProps) {
  const t = useTexts();
  const list = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLElement>(null);
  const before = useRef(openId);
  const isOpen = openId !== undefined;
  const open = groups.flatMap((group) => group.items).find((item) => item.id === openId);

  useEffect(() => {
    const previous = before.current;
    before.current = openId;
    if (previous === openId) return;
    if (openId === undefined) {
      list.current?.querySelector<HTMLElement>(`[data-item="${previous}"]`)?.focus();
      return;
    }
    // Whoever goes through the list with the keyboard stays in it. After resolving one, or when the list is not
    // in view, what had the focus is gone: it goes to the detail that has just opened.
    const isListInView = list.current?.offsetParent != null;
    if (!isListInView || !list.current?.contains(document.activeElement)) detail.current?.focus();
  }, [openId]);

  return (
    <div
      data-slot="review-tray"
      className="grid gap-6 desktop:grid-cols-[minmax(16rem,1fr)_minmax(0,3fr)] desktop:gap-0 desktop:rounded-card desktop:border desktop:border-line desktop:bg-surface desktop:shadow-panel"
    >
      <nav aria-label={label} className={cn("min-w-0 desktop:overflow-hidden desktop:rounded-l-card desktop:border-r desktop:border-line", isOpen && "hidden desktop:block")}>
        <div ref={list} className="flex flex-col gap-6 desktop:gap-0">
          {groups.map((group) => (
            <Group key={group.id} group={group} openId={openId} onOpen={onOpen} />
          ))}
        </div>
      </nav>
      <section
        ref={detail}
        tabIndex={-1}
        aria-label={open ? `${t("tray.detail")}: ${open.title}` : t("tray.detail")}
        className={cn("min-w-0 rounded-card border border-line bg-surface p-4 shadow-panel desktop:border-0 desktop:p-5 desktop:shadow-none", !isOpen && "hidden desktop:block")}
      >
        {isOpen ? (
          <>
            <Button className="mb-4 desktop:hidden" onClick={() => onOpen(undefined)}>
              <ArrowLeft aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
              {t("tray.back")}
            </Button>
            {/* Another one is another detail: nothing written or focused in the previous stays. */}
            <Fragment key={openId}>{children}</Fragment>
          </>
        ) : (
          <StateMessage icon={ListChecks} title={t("tray.choose.title")} text={t("tray.choose.text")} />
        )}
      </section>
    </div>
  );
}

function Group({ group, openId, onOpen }: { group: TrayGroup } & Pick<ReviewTrayProps, "openId" | "onOpen">) {
  const titleId = useId();
  return (
    <div className="flex flex-col gap-3 desktop:gap-0 desktop:border-b desktop:border-line desktop:last:border-b-0">
      {group.title && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1 desktop:border-b desktop:border-line desktop:border-l-2 desktop:border-l-transparent desktop:bg-canvas desktop:py-2 desktop:pr-4 desktop:pl-3">
          <h2 id={titleId} className="text-small-strong">
            {group.title}
          </h2>
          {group.note && <p className="text-label text-ink-soft tabular-nums">{group.note}</p>}
        </div>
      )}
      <ul
        aria-labelledby={group.title && titleId}
        className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-surface desktop:rounded-none desktop:border-0"
      >
        {group.items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              data-item={item.id}
              aria-current={item.id === openId ? "true" : undefined}
              onClick={() => onOpen(item.id)}
              className="flex w-full flex-col items-start gap-1 border-l-2 border-transparent p-4 text-left wrap-anywhere transition-state hover:bg-canvas focus-visible:-outline-offset-2 aria-[current=true]:border-brand-ink aria-[current=true]:bg-brand-soft desktop:gap-0 desktop:py-2 desktop:pr-4 desktop:pl-3"
            >
              <span className="flex w-full flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-strong">{item.title}</span>
                <span className="text-label text-ink-soft tabular-nums">{item.when}</span>
              </span>
              <span className="flex flex-wrap items-center gap-x-2 text-small text-ink-soft">
                {item.subtitle}
                {item.marks?.map((mark) => <StatusChip key={mark.label} {...mark} />)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

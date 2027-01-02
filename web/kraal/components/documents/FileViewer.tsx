"use client";

import { X, ZoomIn, ZoomOut } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState } from "react";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { LoadingState } from "../states/LoadingState";

/** The PDF reader is big, and only whoever opens a PDF needs it. */
const PdfPages = dynamic(() => import("./PdfPages").then((module) => module.PdfPages), {
  ssr: false,
  loading: () => <LoadingState rows={1} />,
});

const PICTURES: readonly string[] = ["image/jpeg", "image/png"];
const ZOOMS = [1, 1.5, 2, 3] as const;

interface FileViewerProps {
  name: string;
  content: Blob;
  /** Missing when it is there from the start: nobody opened it, so it does not take the focus either. */
  onClose?: () => void;
  /** Of its heading, under the one of where it is. */
  level?: 3 | 4;
}

/**
 * Looks at a file inside the page. Nothing in it can run: a picture is only a picture and a PDF is drawn on a canvas,
 * without its scripts, links or forms. Any other type is not opened, whatever its name says.
 */
export function FileViewer({ name, content, onClose, level = 4 }: FileViewerProps) {
  const t = useTexts();
  const id = useId();
  const Heading = `h${level}` as const;
  const region = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);
  const zoom = ZOOMS[step] ?? 1;
  const wasOpened = onClose !== undefined;
  useEffect(() => {
    if (wasOpened) region.current?.focus();
  }, [wasOpened]);

  const fail = () => setHasFailed(true);
  const isPicture = PICTURES.includes(content.type);
  const isReadable = !hasFailed && (isPicture || content.type === "application/pdf");
  return (
    <section ref={region} tabIndex={-1} aria-labelledby={id} className="flex min-w-0 flex-col rounded-card border border-line-strong">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 compact:gap-1">
        <Heading id={id} className="mr-auto min-w-0 text-strong wrap-anywhere">
          {name}
        </Heading>
        {isReadable && (
          <>
            <Button variant="ghost" size="icon" aria-label={t("viewer.smaller")} aria-disabled={step === 0} onClick={() => setStep((n) => Math.max(0, n - 1))}>
              <ZoomOut aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("viewer.bigger")}
              aria-disabled={step === ZOOMS.length - 1}
              onClick={() => setStep((n) => Math.min(ZOOMS.length - 1, n + 1))}
            >
              <ZoomIn aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
            </Button>
          </>
        )}
        {onClose && (
          <Button variant="ghost" size="icon" aria-label={t("viewer.close")} onClick={onClose}>
            <X aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
          </Button>
        )}
      </div>
      {!isReadable ? (
        <p role="alert" className="border-t border-line p-3">{t("viewer.unreadable")}</p>
      ) : isPicture ? (
        <Picture name={name} content={content} zoom={zoom} onFail={fail} />
      ) : (
        <PdfPages name={name} content={content} zoom={zoom} onFail={fail} />
      )}
    </section>
  );
}

export interface PagesProps {
  name: string;
  content: Blob;
  /** 1 is the width there is. */
  zoom: number;
  onFail: () => void;
}

function Picture({ name, content, zoom, onFail }: PagesProps) {
  const t = useTexts();
  const [address, setAddress] = useState<string>();
  useEffect(() => {
    // An address inside this page's memory. It dies with the viewer.
    const made = URL.createObjectURL(content);
    setAddress(made);
    return () => URL.revokeObjectURL(made);
  }, [content]);
  return (
    <Sheet name={name}>
      {address && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={address} alt={t("viewer.picture", { file: name })} onError={onFail} style={{ width: `${zoom * 100}%` }} className="max-w-none" />
      )}
    </Sheet>
  );
}

/** What is looked at: bigger than its place, it moves inside, also with the arrows of the keyboard. */
export function Sheet({ name, children }: { name: string; children: React.ReactNode }) {
  const t = useTexts();
  return (
    <div role="group" aria-label={t("viewer.content", { file: name })} tabIndex={0} className="max-h-dvh overflow-auto rounded-b-card border-t border-line bg-muted">
      {children}
    </div>
  );
}

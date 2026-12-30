"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { openPdf, type Pdf } from "@/lib/documents/pdf";
import { LoadingState } from "../states/LoadingState";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { Sheet, type PagesProps } from "./FileViewer";

/** A PDF, page by page. */
export function PdfPages({ name, content, zoom, onFail }: PagesProps) {
  const t = useTexts();
  const place = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<Pdf>();
  const [page, setPage] = useState(1);
  const fail = useRef(onFail);
  fail.current = onFail;

  useEffect(() => {
    let isLive = true;
    const opening = openPdf(content);
    opening.then(
      (opened) => isLive && setPdf(opened),
      () => isLive && fail.current(),
    );
    return () => {
      isLive = false;
      opening.then((opened) => opened.close(), () => undefined);
    };
  }, [content]);

  useEffect(() => {
    if (!pdf || !canvas.current || !place.current) return;
    const drawing = pdf.draw(page, canvas.current, place.current.clientWidth * zoom);
    drawing.done.catch(() => fail.current());
    return drawing.cancel;
  }, [pdf, page, zoom]);

  return (
    <div ref={place} className="flex min-w-0 flex-col">
      {!pdf && <div className="p-3"><LoadingState rows={1} /></div>}
      {pdf && pdf.pages > 1 && (
        <div className="flex flex-wrap items-center gap-2 px-3 pb-2 compact:gap-1">
          <Button variant="ghost" size="icon" aria-label={t("viewer.previous")} aria-disabled={page === 1} onClick={() => setPage((n) => Math.max(1, n - 1))}>
            <ChevronLeft aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
          </Button>
          <p role="status" className="text-small tabular-nums">
            {t("viewer.page", { page, pages: pdf.pages })}
          </p>
          <Button variant="ghost" size="icon" aria-label={t("viewer.next")} aria-disabled={page === pdf.pages} onClick={() => setPage((n) => Math.min(pdf.pages, n + 1))}>
            <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
          </Button>
        </div>
      )}
      <Sheet name={name}>
        <canvas ref={canvas} role="img" aria-label={t("viewer.pdfPage", { file: name, page })} className="block" />
      </Sheet>
    </div>
  );
}

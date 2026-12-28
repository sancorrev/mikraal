"use client";

import { useRef, useState } from "react";
import { useT } from "@/components/Locale";
import { Button, Icon, SquareButton } from "@/components/ui";
import type { Page } from "@/lib/documents/deliver";
import { ACCEPTED } from "@/lib/documents/prepare";
import u from "@/components/inside/inside.module.css";
import s from "./deliver.module.css";

/** The pages in order, with their photo; while sending, with how much of each has gone. */
export function PageGrid({ pages, onRemove, progress }: { pages: readonly Page[]; onRemove?: (key: string) => void; progress?: boolean }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoomed, setZoomed] = useState<Page>();
  if (pages.length === 0) return null;
  return (
    <>
      <ul className={s.grid}>
        {pages.map((page, i) => (
          <li key={page.key} className={s.page}>
            {page.preview ? (
              <button
                type="button"
                className={s.photo}
                aria-label={t("deliver.zoom", { number: i + 1 })}
                onClick={() => {
                  setZoomed(page);
                  dialog.current?.showModal();
                }}
              >
                {/* A preview in memory: next/image would send it to the server. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={page.preview} alt="" />
              </button>
            ) : (
              <span className={[s.photo, s.pdf].join(" ")}>{t("deliver.pdf")}</span>
            )}
            {onRemove && (
              <span className={s.remove}><SquareButton small icon="close" label={t("deliver.remove", { number: i + 1 })} onClick={() => onRemove(page.key)} /></span>
            )}
            {progress ? <Progress page={page} number={i + 1} /> : <span className={s.name}>{t("deliver.page", { number: i + 1 })}</span>}
          </li>
        ))}
      </ul>
      <dialog ref={dialog} className={s.dialog} aria-label={zoomed && t("deliver.page", { number: pages.findIndex((p) => p.key === zoomed.key) + 1 })} onClose={() => setZoomed(undefined)}>
        {zoomed?.preview && (
          <>
            <SquareButton icon="close" label={t("deliver.closePhoto")} onClick={() => dialog.current?.close()} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={zoomed.preview} alt="" className={s.big} />
          </>
        )}
      </dialog>
    </>
  );
}

function Progress({ page, number }: { page: Page; number: number }) {
  const t = useT();
  const percent = Math.round(page.sent * 100);
  return (
    <div className={s.progress}>
      <div className={s.track} aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
      <p className={s.name}>{t("deliver.page", { number })}</p>
      {page.state === "failed" ? (
        <p className={s.failed}><Icon name="attention" size={18} />{t("deliver.notUploaded")}</p>
      ) : (
        <p className={u.help}>{page.state === "uploaded" ? t("deliver.uploaded") : page.state === "uploading" ? t("deliver.uploadingPart", { percent }) : t("deliver.waiting")}</p>
      )}
    </div>
  );
}

/** Camera, gallery or file. The first time it offers the camera apart; after that the phone asks which. */
export function AddPages({ first, preparing, onFiles }: { first: boolean; preparing: boolean; onFiles: (files: File[]) => void }) {
  const t = useT();
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const picked = (input: HTMLInputElement) => {
    onFiles([...(input.files ?? [])]);
    // So the same file can be chosen again, and the browser lets go of it.
    input.value = "";
  };
  return (
    <>
      <input ref={camera} hidden type="file" accept="image/*" capture="environment" data-testid="camera" onChange={(e) => picked(e.currentTarget)} />
      <input ref={files} hidden type="file" accept={ACCEPTED} multiple data-testid="files" onChange={(e) => picked(e.currentTarget)} />
      {preparing ? (
        <Button kind="secondary" aria-busy>{t("deliver.preparing")}</Button>
      ) : first ? (
        <>
          <Button arrow onClick={() => camera.current?.click()}>{t("deliver.takePhoto")}</Button>
          <Button kind="secondary" onClick={() => files.current?.click()}>{t("deliver.chooseFile")}</Button>
          <p className={u.help}>{t("deliver.accepted")}</p>
        </>
      ) : (
        <Button kind="secondary" icon="plus" onClick={() => files.current?.click()}>{t("deliver.add")}</Button>
      )}
    </>
  );
}

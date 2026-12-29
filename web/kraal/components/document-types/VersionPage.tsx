"use client";

import { ApiError } from "@/lib/api/errors";
import { typeHref } from "@/lib/document-types/routes";
import { ROUTES } from "@/lib/navigation/routes";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { ProblemState } from "../states/ProblemState";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { PublishedText } from "./PublishedText";
import { PublishedOn } from "./TypeText";
import { useType } from "./use-types";

/** A text that was published, as it was: nobody can change it. */
export function VersionPage({ id, version }: { id: string; version: string }) {
  const t = useTexts();
  const [resource, reload] = useType(id);
  const name = resource.status === "ready" ? resource.data.type.name : t("types.one");
  return (
    <KraalPage
      title={t("texts.version", { version })}
      trail={[{ label: t("nav.documents"), href: ROUTES.documents }, { label: name, href: typeHref(id) }]}
    >
      <ResourceView resource={resource} onRetry={reload}>
        {({ type, versions }) => {
          const found = versions.find((one) => String(one.version) === version);
          if (!found) return <ProblemState problem={new ApiError("not-found", 404)} onRetry={reload} />;
          return (
            <div className="flex max-w-reading-max flex-col gap-5">
              <p><PublishedOn version={found} /></p>
              <Notice>{t("texts.fixed")}</Notice>
              <PublishedText type={type} version={found} />
            </div>
          );
        }}
      </ResourceView>
    </KraalPage>
  );
}

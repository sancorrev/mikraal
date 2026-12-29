"use client";

import { ApiError } from "@/lib/api/errors";
import { typeHref } from "@/lib/document-types/routes";
import { ROUTES } from "@/lib/navigation/routes";
import { KraalPage } from "../frame/KraalPage";
import { PageLayout } from "../PageLayout";
import { ProblemState } from "../states/ProblemState";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { Card } from "../ui/card";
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
            <PageLayout
              summary={
                <Card className="flex flex-col gap-3">
                  <p><PublishedOn version={found} /></p>
                  <p className="text-small text-ink-soft">{t("texts.fixed")}</p>
                </Card>
              }
            >
              <Card>
                <PublishedText type={type} version={found} level={2} />
              </Card>
            </PageLayout>
          );
        }}
      </ResourceView>
    </KraalPage>
  );
}

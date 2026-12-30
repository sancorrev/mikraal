"use client";

import { useCallback } from "react";
import { payments } from "@/lib/payments";
import { useResource } from "@/lib/use-resource";
import { FileViewer } from "../documents/FileViewer";
import { ResourceView } from "../states/ResourceView";

interface ProofFileProps {
  paymentId: string;
  proofId: string;
  name: string;
  /** Missing where it is there from the start. */
  onClose?: () => void;
}

/** What the family sent, on screen. Each time it is shown is recorded, and it is kept only while it is. */
export function ProofFile({ paymentId, proofId, ...viewer }: ProofFileProps) {
  const [content, reload] = useResource(useCallback(() => payments.openProof(paymentId, proofId), [paymentId, proofId]));
  return (
    <ResourceView resource={content} onRetry={reload}>
      {(data) => <FileViewer {...viewer} content={data} />}
    </ResourceView>
  );
}

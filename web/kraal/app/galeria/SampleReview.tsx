"use client";

import { Inbox } from "lucide-react";
import { useState } from "react";
import { ChangeComparison } from "@/components/review/ChangeComparison";
import { ReasonDialog } from "@/components/review/ReasonDialog";
import { ReviewActions } from "@/components/review/ReviewActions";
import { ReviewHeader } from "@/components/review/ReviewHeader";
import { ReviewTray } from "@/components/review/ReviewTray";
import { StateMessage } from "@/components/states/StateMessage";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/lib/api/errors";
import { nextAfter } from "@/lib/review-queue";
import { SAMPLE_REQUESTS } from "./samples";

/** The tray with the comparison and the rejection, as the applications will use them. Nothing is sent. */
export function SampleReview({ rejectFails = false }: { rejectFails?: boolean }) {
  const [items, setItems] = useState(SAMPLE_REQUESTS);
  const [openId, setOpenId] = useState<string>();
  const [isRejecting, setIsRejecting] = useState(false);
  const open = items.find((item) => item.id === openId);

  const resolve = (id: string) => {
    setOpenId(nextAfter(items.map((item) => item.id), id));
    setItems(items.filter((item) => item.id !== id));
  };

  if (items.length === 0) {
    return (
      <Card>
        <StateMessage role="status" icon={Inbox} title="No queda nada por revisar" text="Cuando una familia envíe algo, aparecerá aquí." />
      </Card>
    );
  }
  return (
    <ReviewTray label="Solicitudes por revisar" groups={[{ id: "all", items }]} openId={openId} onOpen={setOpenId}>
      {open && (
        <div className="flex flex-col gap-5">
          <ReviewHeader title={`Cambio de datos de ${open.title}`}>
            {open.subtitle} · lo envió {open.sentBy} el {open.when}
          </ReviewHeader>
          <ChangeComparison label={`Cambio de datos de ${open.title}`} fields={open.fields} />
          <ReviewActions onApprove={() => resolve(open.id)} onAdjust={() => resolve(open.id)} onReject={() => setIsRejecting(true)} />
          <ReasonDialog
            isOpen={isRejecting}
            onOpenChange={setIsRejecting}
            title={`Rechazar el cambio de ${open.title}`}
            description="Los datos se quedan como están ahora."
            confirmLabel="Rechazar cambio"
            isReadByFamily
            maxLength={500}
            onConfirm={async () => {
              if (rejectFails) throw new ApiError("change-request-already-resolved", 409);
              resolve(open.id);
            }}
          />
        </div>
      )}
    </ReviewTray>
  );
}

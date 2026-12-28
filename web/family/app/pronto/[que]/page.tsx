import { notFound } from "next/navigation";
import type { MessageKey } from "@mikraal/common/i18n";
import { NeedsSession } from "@/components/NeedsSession";
import { Provisional } from "@/components/Provisional";

/** Where the home leads for what is not built yet: it says what will be there and lets the person go back. */
const PARTS: Record<string, MessageKey> = {
  salud: "provisional.health",
  datos: "provisional.data",
  actualizacion: "provisional.update",
  renovacion: "provisional.renewal",
  avisos: "provisional.announcement",
  "mi-ficha": "provisional.myRecord",
  invitacion: "provisional.haveInvitation",
};

export default async function Page({ params }: { params: Promise<{ que: string }> }) {
  const { que } = await params;
  const message = Object.hasOwn(PARTS, que) ? PARTS[que] : undefined;
  if (!message) notFound();
  return (
    <Provisional message={message} back="/inicio">
      <NeedsSession />
    </Provisional>
  );
}

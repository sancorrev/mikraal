"use client";

import { FileText } from "lucide-react";
import { StateMessage } from "@/components/states/StateMessage";
import { KraalPage } from "@/components/frame/KraalPage";
import { Card } from "@/components/ui/card";

/** A screen inside another, with its trail. */
export default function SampleDocumentsPage() {
  return (
    <KraalPage title="Documento de identidad" trail={[{ label: "Documentos", href: "/galeria/marco/documentos" }]}>
      <Card>
        <StateMessage icon={FileText} title="Aún no hay versiones" text="Aquí se verán los cambios de este tipo de documento." />
      </Card>
    </KraalPage>
  );
}

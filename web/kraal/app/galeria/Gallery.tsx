"use client";

import { FolderOpen, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ReasonDialog } from "@/components/review/ReasonDialog";
import { LoadingState } from "@/components/states/LoadingState";
import { ResourceView } from "@/components/states/ResourceView";
import { StateMessage } from "@/components/states/StateMessage";
import { StatusChip } from "@/components/StatusChip";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/lib/api/errors";
import { SampleReview } from "./SampleReview";
import { SampleRoster } from "./SampleRoster";

const nothing = () => {};

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h2 className="text-heading">{title}</h2>
      {children}
    </section>
  );
}

/** Every component of the base. In Spanish and with invented data: only the team sees it. */
export function Gallery() {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <main className="mx-auto flex min-h-dvh max-w-content-max flex-col gap-8 px-4 py-8 tablet:px-6">
      <h1 className="text-title">Galería</h1>
      <p>
        Componentes de la base, solo en desarrollo. También, <Link className="underline" href="/galeria/marco/censo">el marco con pantallas de ejemplo</Link> y{" "}
        <Link className="underline" href="/simulador">los datos de prueba</Link>.
      </p>
      <Block title="Botones">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary"><Plus aria-hidden="true" className="size-icon-md" />Añadir persona</Button>
          <Button variant="secondary">Ajustar y aprobar</Button>
          <Button>Rechazar</Button>
          <Button variant="ghost">Volver a la lista</Button>
          <Button variant="primary" size="lg">Aprobar cambio</Button>
          <Button aria-disabled="true">Enviar recordatorio</Button>
          <span className="text-small text-ink-soft">Disponible mañana: solo se recuerda una vez al día.</span>
        </div>
      </Block>
      <Block title="Estados de una cosa">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip kind="done" label="Al día" />
          <StatusChip kind="action" label="Cambio por aprobar" />
          <StatusChip kind="neutral" label="En lista de espera" />
          <span className="flex w-sidebar-width"><StatusChip kind="action" label="3 de 4" detail="documento de identidad caducado" /></span>
          <Avatar name="Lucía Herrero" />
        </div>
      </Block>
      <Block title="Tabla">
        <SampleRoster initial={["m1", "m3", "m7"]} />
      </Block>
      <Block title="Bandeja, comparador y motivo">
        <SampleReview />
      </Block>
      <Block title="Diálogo con motivo, cuando falla">
        <div>
          <Button onClick={() => setIsAsking(true)}>Rechazar solicitud</Button>
        </div>
        <ReasonDialog
          isOpen={isAsking}
          onOpenChange={setIsAsking}
          title="Rechazar la solicitud de Hugo Sáez"
          description="La plaza queda libre."
          confirmLabel="Rechazar solicitud"
          isReadByFamily
          onConfirm={() => Promise.reject(new ApiError("enrollment-already-decided", 409))}
        />
      </Block>
      <Block title="Cargando, vacío, error y sin conexión">
        <div className="grid gap-4 desktop:grid-cols-2">
          <Card><LoadingState rows={3} /></Card>
          <Card>
            <StateMessage
              icon={FolderOpen}
              title="Aún no pides ningún documento"
              text="Crea el primero y las familias lo verán en su app."
              action={<Button variant="primary">Crear tipo de documento</Button>}
            />
          </Card>
          <Card>
            <ResourceView resource={{ status: "failed", problem: new ApiError("internal-error", 500) }} onRetry={nothing}>{() => null}</ResourceView>
          </Card>
          <Card>
            <ResourceView resource={{ status: "failed", problem: new ApiError("offline") }} onRetry={nothing}>{() => null}</ResourceView>
          </Card>
        </div>
        <Card>
          <ResourceView resource={{ status: "ready", data: "Lo ya cargado sigue a la vista.", problem: new ApiError("offline") }} onRetry={nothing}>
            {(text) => <p>{text}</p>}
          </ResourceView>
        </Card>
      </Block>
    </main>
  );
}

"use client";

import { useState } from "react";
import { Checkbox, Field, OptionGroup, PasswordField, Switch } from "@/components/controls";
import { GroupMark, Initial, Pairs, Row, RowIcon, Segments, Tick, Title, Zone } from "@/components/inside/pieces";
import { Button, Feather, Headline, Panel, PersonRow, SquareButton, StepBar, Subtitle } from "@/components/ui";

const LANGUAGES = [
  { value: "es-ES", label: "Castellano" },
  { value: "ca-ES", label: "Català" },
  { value: "ca-ES-valencia", label: "Valencià" },
  { value: "eu-ES", label: "Euskara" },
] as const;

/** Example data is invented. */
export function Gallery() {
  const [email, setEmail] = useState("carla.molina@example.com");
  const [password, setPassword] = useState("botas con barro");
  const [adult, setAdult] = useState(true);
  const [terms, setTerms] = useState(false);
  const [siblings, setSiblings] = useState(false);
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]["value"]>("es-ES");
  const section = (title: string) => <h2 style={{ font: "500 0.875rem/1.25rem var(--font-inter)", color: "var(--color-tinta-suave)", marginTop: 18 }}>{title}</h2>;
  return (
    <main style={{ display: "flex", flexDirection: "column", gap: 10, padding: "calc(24px + env(safe-area-inset-top)) 24px 48px" }}>
      <Headline>Galería</Headline>
      <Subtitle>Componentes de la base, solo en desarrollo.</Subtitle>
      {section("Botones")}
      <Button arrow>Seguir</Button>
      <Button block>Crear cuenta</Button>
      <Button kind="secondary" icon="plus">Añadir a otra persona</Button>
      <Button kind="quiet">Crear una cuenta</Button>
      <Button kind="text">Ya tengo cuenta</Button>
      <Button kind="disabled">Marca las dos casillas</Button>
      {section("Campos")}
      <Field label="Correo" type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Contraseña" showLabel="Mostrar la contraseña" value={password} onChange={setPassword} />
      <Field label="Móvil" type="tel" defaultValue="600" error="Escribe los nueve números del móvil." />
      {section("Opciones")}
      <span id="galeria-idioma">Idioma de la app</span>
      <OptionGroup labelledBy="galeria-idioma" options={LANGUAGES} value={language} onChange={setLanguage} />
      {section("Casillas e interruptor")}
      <Checkbox label="Tengo 18 años o más" checked={adult} onChange={setAdult} />
      <Checkbox label="Acepto las condiciones de uso" checked={terms} onChange={setTerms} />
      <Switch title="Tiene hermanos en el grupo" subtitle="Opcional" checked={siblings} onChange={setSiblings} />
      {section("Barra de pasos y botones cuadrados")}
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <SquareButton label="Volver" icon="chevronLeft" />
        <StepBar step={2} total={5} label="Paso 2 de 5" />
      </div>
      {section("Fila de persona")}
      <PersonRow initials="CM" name="Carla Molina Ruiz" detail="Madre · Eres tú" main />
      <PersonRow initials="SV" name="Sergio Vidal Peña" detail="Padre" edit={<SquareButton small label="Editar a Sergio" icon="pencil" />} />
      {section("Panel y pluma")}
      <div style={{ position: "relative", height: 240, overflow: "hidden", background: "var(--color-morado)", borderRadius: 12 }}>
        <Feather style={{ position: "absolute", left: 210, top: -60, width: 130, height: 370 }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 120, bottom: 0 }}>
          <Panel style={{ height: "100%" }}><strong>Panel con 16 arriba</strong></Panel>
        </div>
      </div>
      {section("Dentro: cabecera, titulares y filas")}
      <Zone feather="noGroup" closed>
        <GroupMark name="Brezo 214" />
        <Title as="h2" size={44}>Hola, Carla</Title>
      </Zone>
      <Row href="/galeria" lead={<Initial main>N</Initial>} title="Ficha de salud" detail="Nora · Falta por entregar" />
      <Row plain href="/galeria" lead={<Tick />} title="Tarjeta sanitaria" detail="Hasta el 30 jun 2028" />
      <Row plain href="/galeria" lead={<RowIcon name="calendar" />} title="Documento de identidad" detail="En revisión" />
      <Segments done={3} total={4} />
      <Pairs pairs={[["Tu respuesta", "Sí, autorizo"], ["Firma", "Carla Molina Ruiz"]]} />
    </main>
  );
}

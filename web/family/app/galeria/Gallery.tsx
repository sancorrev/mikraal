"use client";

import { useState } from "react";
import { Checkbox, Field, Option, PasswordField, Switch } from "@/components/controls";
import { Button, Feather, Headline, Panel, PersonRow, SquareButton, StepBar, Subtitle } from "@/components/ui";

const LANGUAGES = ["Castellano", "Català", "Valencià", "Euskara"];

/** Example data is invented. */
export function Gallery() {
  const [email, setEmail] = useState("carla.molina@example.com");
  const [password, setPassword] = useState("botas con barro");
  const [adult, setAdult] = useState(true);
  const [terms, setTerms] = useState(false);
  const [siblings, setSiblings] = useState(false);
  const [language, setLanguage] = useState(0);
  const section = (title: string) => <h2 style={{ font: "500 0.875rem/1.25rem var(--font-inter)", color: "var(--color-tinta-suave)", marginTop: 18 }}>{title}</h2>;
  return (
    <main style={{ display: "flex", flexDirection: "column", gap: 10, padding: "calc(24px + env(safe-area-inset-top)) 24px 48px" }}>
      <Headline>Galería</Headline>
      <Subtitle>Componentes de la base, solo en desarrollo.</Subtitle>
      {section("Botones")}
      <Button arrow>Seguir</Button>
      <Button block>Crear cuenta</Button>
      <Button kind="secondary" icon="plus">Añadir a otra persona</Button>
      <Button kind="text">Ya tengo cuenta</Button>
      <Button kind="disabled">Marca las dos casillas</Button>
      {section("Campos")}
      <Field label="Correo" type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Contraseña" showLabel="Mostrar la contraseña" value={password} onChange={setPassword} />
      <Field label="Móvil" type="tel" defaultValue="600" error="Escribe los nueve números del móvil." />
      {section("Opciones")}
      <div role="radiogroup" aria-label="Idioma de la app" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
        {LANGUAGES.map((l, i) => <Option key={l} label={l} checked={language === i} onSelect={() => setLanguage(i)} />)}
      </div>
      {section("Casillas e interruptor")}
      <Checkbox label="Tengo 18 años o más" checked={adult} onChange={setAdult} />
      <Checkbox label="Acepto las condiciones de uso" checked={terms} onChange={setTerms} />
      <Switch title="Tiene hermanos en el grupo" subtitle="Opcional" checked={siblings} onChange={setSiblings} />
      {section("Barra de pasos y botones cuadrados")}
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <SquareButton label="Volver" icon="chevronLeft" />
        <StepBar step={2} total={5} />
      </div>
      {section("Fila de persona")}
      <PersonRow initials="CM" name="Carla Molina Ruiz" detail="Madre · Eres tú" main />
      <PersonRow initials="SV" name="Sergio Vidal Peña" detail="Padre" edit={<SquareButton small label="Editar a Sergio" icon="pencil" />} />
      {section("Panel y pluma")}
      <div style={{ position: "relative", height: 240, overflow: "hidden", background: "var(--color-morado)", borderRadius: 12 }}>
        <Feather style={{ position: "absolute", left: 210, top: -60, width: 130, height: "auto", opacity: 1 }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 120, bottom: 0 }}>
          <Panel style={{ height: "100%" }}><strong>Panel con 16 arriba</strong></Panel>
        </div>
      </div>
    </main>
  );
}

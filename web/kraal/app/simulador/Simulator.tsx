"use client";

import Link from "next/link";
import { useState } from "react";
import { AnswerChips } from "@/components/AnswerChips";
import type { Option } from "@/lib/choices";
import { PERSONA_COOKIE, SCENARIO_COOKIE, type PersonaId, type Scenario } from "@/lib/fake/simulation";

const PEOPLE: readonly Option<PersonaId>[] = [
  { id: "group-coordinator", label: "Coordinación de grupo" },
  { id: "section-coordinator", label: "Coordinación de sección" },
  { id: "secretary", label: "Secretaría" },
  { id: "treasurer", label: "Tesorería" },
  { id: "scouter", label: "Scouter sin cargo" },
];

const ANSWERS: readonly Option<Scenario>[] = [
  { id: "normal", label: "Normal" },
  { id: "slow", label: "Lento (2,5 s)" },
  { id: "error", label: "Falla" },
  { id: "offline", label: "Sin conexión" },
  { id: "signed-out", label: "Sin sesión" },
  { id: "session-ended", label: "Sesión terminada" },
  { id: "no-second-factor", label: "Sin segundo paso" },
  { id: "family-account", label: "Cuenta de familia" },
  { id: "several-groups", label: "Varios grupos" },
  { id: "overtaken", label: "Otra persona se adelanta" },
  { id: "unverified-group", label: "Grupo sin verificar" },
  { id: "no-account", label: "Sin cuenta para los pagos" },
  { id: "sign-in-again", label: "Pide entrar otra vez para la cuenta" },
  { id: "no-destinations", label: "Cargo sin nada que hacer" },
];

const remember = (cookie: string, value: string) => {
  document.cookie = `${cookie}=${value}; Path=/; SameSite=Lax`;
};

/** A tool for trying the web, in Spanish because only the team sees it. Not a designed screen. */
export function Simulator(props: { initialPersona: PersonaId; initialScenario: Scenario }) {
  const [persona, setPersona] = useState(props.initialPersona);
  const [scenario, setScenario] = useState(props.initialScenario);
  return (
    <main className="mx-auto flex max-w-reading-max flex-col gap-5 p-4 desktop:py-16">
      <h1 className="text-title">Datos de prueba</h1>
      <p>La web usa datos inventados. Lo que ve cada cargo es un ejemplo, no una decisión sobre permisos.</p>
      <h2 className="text-heading">Quién trabaja</h2>
      <AnswerChips
        label="Quién trabaja"
        options={PEOPLE}
        value={persona}
        onChange={(id) => (remember(PERSONA_COOKIE, id), setPersona(id))}
      />
      <h2 className="text-heading">Cómo responde</h2>
      <AnswerChips
        label="Cómo responde"
        options={ANSWERS}
        value={scenario}
        onChange={(id) => (remember(SCENARIO_COOKIE, id), setScenario(id))}
      />
      <p className="flex flex-wrap gap-4">
        <Link className="underline" href="/">Abrir la web</Link>
        <Link className="underline" href="/galeria">Galería</Link>
        <Link className="underline" href="/galeria/marco/censo">Marco con pantallas de ejemplo</Link>
      </p>
    </main>
  );
}

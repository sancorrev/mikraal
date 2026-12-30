"use client";

import type { RosterMember } from "@/lib/roster/types";
import { roster } from "@/lib/roster";
import { useResource } from "@/lib/use-resource";
import { cn } from "@/lib/cn";
import type { Look, PersonProps } from "./person";
import { PersonCard } from "./PersonCard";
import { PersonRow } from "./PersonRow";

interface State {
  title: string;
  text: string;
  /** Their place in the list. */
  who: number;
  look?: Look;
  isChoosing?: boolean;
  isSelected?: boolean;
  isAsked?: boolean;
  cannotAsk?: boolean;
  change?: Partial<RosterMember>;
}

const COMMON: readonly State[] = [
  { title: "Sin tocar", text: "Toda la persona se puede tocar.", who: 0 },
  { title: "Al tocarla", text: "Se oscurece un instante y se abre su ficha.", who: 0, look: "pressed" },
  { title: "Con el teclado", text: "Un solo salto por persona. Intro la abre.", who: 0, look: "focus" },
];
const AFTER: readonly State[] = [
  { title: "Recién pedido", text: "Se ve a quién se le acaba de pedir. Dura hasta salir del censo.", who: 0, isAsked: true },
  { title: "Todo al día", text: "Lo resuelto no llama la atención.", who: 5 },
  { title: "Falta de todo", text: "Lo cálido es solo para lo que pide algo.", who: 3 },
  { title: "No autoriza algo", text: "Se lee sin abrir la ficha.", who: 4 },
  {
    title: "Nombres largos",
    text: "Nada se corta.",
    who: 0,
    change: { name: "María de los Ángeles", surnames: "Fernández de Córdoba Goikoetxea", guardians: [{ name: "Montserrat", surnames: "Goikoetxea Etxeberria", personId: "0193f1a0-0000-7000-8000-0000000e0901", appState: "active" }] as unknown as RosterMember["guardians"] },
  },
];
const STATES: Readonly<Record<"list" | "cards", readonly State[]>> = {
  list: [
    ...COMMON,
    { title: "Eligiendo, sin marcar", text: "La casilla ocupa el sitio de las iniciales. Tocar marca, no abre.", who: 0, isChoosing: true },
    { title: "Marcada", text: "Fondo suave y casilla llena. Nada cambia de sitio.", who: 0, isChoosing: true, isSelected: true },
    ...AFTER,
  ],
  cards: [
    ...COMMON,
    { title: "Marcada", text: "Borde morado y casilla llena. Nada cambia de sitio, y tocarla la sigue abriendo.", who: 0, isSelected: true },
    ...AFTER,
    { title: "Quien no puede pedir documentos", text: "Sin casilla. En la lista, no sale «Seleccionar».", who: 1, cannotAsk: true },
  ],
};

/** Each state of a person, drawn with the same pieces as the prototype. */
export function States({ proposal }: { proposal: "list" | "cards" }) {
  const [members] = useResource(roster.members);
  if (members.status !== "ready") return null;
  return (
    <main className="flex flex-col gap-6 p-4 pb-12">
      <h1 className="text-title">{proposal === "list" ? "A. Lista" : "B. Tarjetas"}</h1>
      {STATES[proposal].map(({ title, text, who, look, isChoosing = false, isSelected = false, isAsked = false, cannotAsk, change }) => {
        const props: PersonProps = { member: { ...members.data[who]!, ...change }, href: "#", look, isSelected, isAsked, onToggle: cannotAsk ? undefined : () => {} };
        return (
          <section key={title} className="flex flex-col gap-2">
            <h2 className="text-strong">{title}</h2>
            <p className="text-small text-ink-soft">{text}</p>
            <ul inert className={cn(proposal === "list" && "overflow-hidden rounded-card border border-line bg-surface shadow-panel")}>
              {proposal === "list" ? <PersonRow {...props} isChoosing={isChoosing} /> : <PersonCard {...props} />}
            </ul>
          </section>
        );
      })}
    </main>
  );
}

"use client";
import { useState } from "react";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { FormPanel } from "../FormPanel";
import { KraalPage } from "../frame/KraalPage";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { Button } from "../ui/button";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { HOLDER, IBAN } from "./data";

export function AccountPage() {
  const [asks, setAsks] = useState<"sign-in" | "account">();
  const [done, setDone] = useState<string>();
  return (
    <KraalPage title="Cuenta y descuento" trail={[{ label: "Pagos", href: "/pagos" }]}>
      <div className="flex max-w-reading-max flex-col gap-5 desktop:gap-4">
        <DoneNotice text={done} />
        <Section level={2} title="La cuenta a la que transfieren las familias">
          <Facts facts={[{ label: "Titular", value: HOLDER }, { label: "IBAN", value: <span className="tabular-nums">{IBAN}</span> }, { label: "Desde", value: "1 de septiembre de 2026" }]} />
          <Button size="sm" className="self-start compact:min-h-button" onClick={() => setAsks("sign-in")}>Cambiar la cuenta</Button>
        </Section>
        <FormPanel>
          <div className="flex flex-col gap-1"><h2 className="text-strong">Descuento por hermanos</h2><p className="text-small text-ink-soft">Para cada uno, en las cuotas que lo tengan. Cambiarlo no toca lo que ya está pedido.</p></div>
          <div className="grid gap-4 tablet:grid-cols-2">
            <Field><FieldLabel htmlFor="two">Con dos hermanos, en %</FieldLabel><Input id="two" inputMode="numeric" defaultValue="10" /></Field>
            <Field><FieldLabel htmlFor="three">Con tres o más, en %</FieldLabel><Input id="three" inputMode="numeric" defaultValue="20" /></Field>
          </div>
          <Button className="self-start" onClick={() => setDone("Descuento guardado.")}>Guardar el descuento</Button>
        </FormPanel>
      </div>
      <ReviewDialog isOpen={asks !== undefined} onOpenChange={() => setAsks(undefined)}>
        {asks === "sign-in" ? (
          <DecisionForm key="1" title="Entra otra vez para cambiar la cuenta" description="Es a donde las familias mandan su dinero, así que lo confirmamos con tu contraseña y tu código. Volverás aquí mismo." confirmLabel="Entrar otra vez" onConfirm={() => Promise.resolve()} onDone={() => setAsks("account")} />
        ) : (
          <DecisionForm key="2" title="Cambiar la cuenta del grupo" description="Al guardar, avisaremos por correo a toda la coordinación. A las familias con algo por pagar, la app les pedirá que lo comprueben con vosotros." confirmLabel="Cambiar la cuenta" onConfirm={() => Promise.resolve()} onDone={() => { setAsks(undefined); setDone("Cuenta cambiada. Hemos avisado a la coordinación."); }}>
            <Field><FieldLabel htmlFor="holder">Titular</FieldLabel><Input id="holder" defaultValue={HOLDER} autoComplete="off" /></Field>
            <Field><FieldLabel htmlFor="iban">IBAN</FieldLabel><Input id="iban" autoComplete="off" /></Field>
          </DecisionForm>
        )}
      </ReviewDialog>
    </KraalPage>
  );
}

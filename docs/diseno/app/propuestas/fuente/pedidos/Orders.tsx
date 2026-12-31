"use client";

import { useState } from "react";
import { OptionGroup } from "@/components/controls";
import { Bar, Facts, Top } from "@/components/inside/activities/pieces";
import { Initial, Row, Section, Title } from "@/components/inside/pieces";
import { SentPage } from "@/components/inside/SentPage";
import { Button, ButtonLink, Icon } from "@/components/ui";
import a from "@/components/inside/activities/activities.module.css";
import p from "@/components/inside/payments/payments.module.css";
import u from "@/components/inside/inside.module.css";
import s from "./orders.module.css";

const eur = (c: number) => `${(c / 100).toLocaleString("es-ES", { minimumFractionDigits: c % 100 ? 2 : 0 })} €`;
const ITEMS = [
  { id: "polar", name: "Polar del grupo", cents: 2500, sizes: ["8-10", "10-12", "S", "M", "L", "XL"] },
  { id: "camisa", name: "Camisa de uniforme", cents: 2200, sizes: ["8-10", "10-12", "S", "M", "L"] },
  { id: "panoleta", name: "Pañoleta", cents: 600, sizes: [] as string[] },
];
interface Line { name: string; size?: string; quantity: number; cents: number }
const LUCIA: Line[] = [{ name: "Polar del grupo", size: "M", quantity: 1, cents: 2500 }, { name: "Pañoleta", quantity: 2, cents: 600 }];

function Lines({ lines }: { lines: Line[] }) {
  return (
    <ul className={s.lines}>
      {lines.map((l) => <li key={l.name + l.size}><span>{l.quantity} × {l.name}{l.size && `, talla ${l.size}`}</span><b>{eur(l.quantity * l.cents)}</b></li>)}
      <li className={s.sum}><b>Total</b><b>{eur(lines.reduce((x, l) => x + l.quantity * l.cents, 0))}</b></li>
    </ul>
  );
}

/** 39 · Payments, with what can be ordered at the end: it is not something pending. */
export function PaymentsWith() {
  return (
    <main className={u.page}>
      <Top href="/inicio" label="calendar.backHome" back name="Inicio">
        <Title as="h1" size={44}>Pagos</Title>
        <div className={p.total}><p className={[u.title, p.figure].join(" ")}>65 €</p><p className={a.strong}>1 pago por hacer</p></div>
      </Top>
      <div className={[u.margin, a.body].join(" ")}>
        <Section title="Por pagar">
          <ul className={a.days}><li className={a.day}>
            <p className={a.date}><Title as="span" size={34}>31</Title><span className={a.weekday}>ene</span></p>
            <ul className={a.ofDay}><li><a href="#" className={[a.activity, a.open].join(" ")}>
              <span className={a.text}><span className={a.title}>Cuota de ronda</span><span className={a.detail}>Lucía, plazo 2 de 3</span></span><span className={p.amount}>65 €</span>
            </a></li></ul>
          </li></ul>
        </Section>
        <Section title="Pedir al grupo" className={p.closer}>
          <p className={u.help17}>Solo si te interesa. Si no pides nada, no debes nada.</p>
          <ul className={p.plain}>
            <li><Row href="#" plain title="Uniforme y polar" detail="Hasta el 10 de febrero" /></li>
          </ul>
        </Section>
      </div>
    </main>
  );
}

/** 49 · A form: what there is, and each child's order. */
export function Form({ state }: { state?: string }) {
  const closed = state === "cerrado";
  return (
    <main className={u.page}>
      <Top href="/pagos" label="payments.back" back name="Pagos">
        <div className={p.heading}>
          <Title as="h1" size={44}>Uniforme y polar</Title>
          {closed ? <p className={a.sign}><Icon name="lock" /><span>El plazo para pedir ha terminado</span></p> : <p className={a.strong}>Puedes pedir hasta el miércoles 10 de febrero</p>}
        </div>
      </Top>
      <div className={[u.margin, a.body].join(" ")}>
        {!closed && <p>Si pides ahora, llega antes del campamento de Semana Santa. La camisa es obligatoria en los desfiles; el polar, no.</p>}
        <ul className={a.rows}>
          <li className={a.card}>
            <div className={a.fact}><Initial white>L</Initial><div className={a.text}><p className={a.semibold}>Lucía</p>
              <p className={s.soft}>{closed ? "Pagado y entregado" : "Por pagar hasta el 28 de febrero"}</p></div></div>
            <Lines lines={LUCIA} />
            {!closed && <a href="#" className={a.link}>Cambiar o cancelar</a>}
          </li>
          {!closed && <li><Row href="#" lead={<Initial>M</Initial>} title="Pedir para Mario" detail="Todavía no tiene nada pedido" /></li>}
        </ul>
        {!closed && (
          <Section title="Qué hay y cuánto cuesta">
            <ul className={s.lines}>{ITEMS.map((i) => <li key={i.id}><span>{i.name}</span><b>{eur(i.cents)}</b></li>)}</ul>
          </Section>
        )}
      </div>
      {!closed && <div className={a.foot}><ButtonLink href="#" arrow>Pagar el pedido de Lucía</ButtonLink></div>}
    </main>
  );
}

/** 50 · What is ordered for one child: how many of each and, once there is one, its size. */
export function Ordering({ state }: { state?: string }) {
  const change = state === "cambiar";
  const [n, setN] = useState<Record<string, number>>(state ? { polar: 1, panoleta: 2 } : {});
  const [size, setSize] = useState<Record<string, string>>(state ? { polar: "M" } : {});
  const total = ITEMS.reduce((x, i) => x + (n[i.id] ?? 0) * i.cents, 0);
  return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href="/pagos" name="Uniforme y polar" />
        <Title as="h1" size={44}>{change ? "Cambiar el pedido de Lucía" : "Pedido para Lucía"}</Title>
        <ul className={s.items}>
          {ITEMS.map((i) => {
            const c = n[i.id] ?? 0;
            const set = (v: number) => setN({ ...n, [i.id]: v });
            return (
              <li key={i.id}>
                <div className={s.item}>
                  <div><b>{i.name}</b><span className={s.soft}>{eur(i.cents)}</span></div>
                  <div className={s.count} role="group" aria-label={`Cuántos: ${i.name}`}>
                    {c > 0 && <><button type="button" aria-label="Quitar uno" onClick={() => set(c - 1)}><span className={s.minus} /></button><output>{c}</output></>}
                    <button type="button" aria-label="Añadir uno" onClick={() => set(c + 1)}><Icon name="plus" /></button>
                  </div>
                </div>
                {c > 0 && i.sizes.length > 0 && (
                  <>
                    <OptionGroup className={s.sizes} label={`Talla: ${i.name}`} options={i.sizes.map((x) => ({ value: x, label: x }))} value={size[i.id]} onChange={(v) => setSize({ ...size, [i.id]: v })} />
                    <button type="button" className={a.link}>Añadir otra talla</button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {change && <button type="button" className={a.link}><Icon name="close" size={20} />Cancelar el pedido</button>}
      </div>
      <div className={a.foot}>
        <div className={s.footTotal}><span className={s.soft}>{total ? "Se paga hasta el 28 de febrero" : "Elige lo que quieras"}</span><Title as="b" size={34}>{eur(total)}</Title></div>
        <Button arrow aria-disabled={!total}>{change ? "Guardar los cambios" : "Hacer el pedido"}</Button>
      </div>
    </main>
  );
}

/** 51 · Ordered. */
export function Ordered() {
  return (
    <SentPage who="Lucía" title="Pedido hecho" help="1 polar talla M y 2 pañoletas: 37 €."
      points={[{ icon: "euro", text: "Se paga por transferencia hasta el 28 de febrero, como lo demás." }, { icon: "pencil", text: "Puedes cambiarlo o cancelarlo hasta el 10 de febrero, si aún no has enviado el justificante." }, { icon: "check", text: "El grupo te lo dará en mano cuando llegue." }]}
      button="Pagar ahora" onButton={() => {}} second={{ label: "Pedir también para Mario", onPress: () => {} }} />
  );
}

/** 40 · The next part, or all that is left. */
export function PayParts({ state }: { state?: string }) {
  const camp = state === "campamento";
  const parts = camp ? [10000, 19000] : [6500, 13000];
  const total = camp ? 29000 : 13000;
  const [way, setWay] = useState(state === "todo" ? "all" : "next");
  const sum = way === "all" ? total : parts[0]!;
  const option = (value: string, title: string, detail: string, cents: number) => (
    <button type="button" role="radio" aria-checked={way === value} className={s.way} onClick={() => setWay(value)}>
      <span className={s.dot} aria-hidden="true"><Icon name="check" size={18} /></span><span><b>{title}</b>{detail}</span><span className={p.amount}>{eur(cents)}</span>
    </button>
  );
  if (state === "revision") {
    return (
      <main className={u.page}>
        <Top href="/pagos" label="payments.back" back name="Pagos"><div className={p.heading}><p className={a.semibold}>Lucía, plazos 2 y 3 de 3</p><Title as="h1" size={34}>Cuota de ronda</Title>
          <p className={[u.title, p.figure].join(" ")}>130 €</p><p className={a.sign}><Icon name="clock" /><span>En revisión</span></p></div></Top>
        <div className={[u.margin, a.body].join(" ")}>
          <Facts facts={[{ icon: "document", text: "Enviaste un justificante por los dos plazos el 12 de enero." }, { icon: "clock", text: "La tesorería lo comprueba y te llegará un solo recibo por 130 €." }]} />
        </div>
      </main>
    );
  }
  return (
    <main className={u.page}>
      <Top href="/pagos" label="payments.back" back name="Pagos"><div className={p.heading}>
        <p className={a.semibold}>{camp ? "Mario, plazo 1 de 2" : "Lucía, plazo 2 de 3"}</p><Title as="h1" size={34}>{camp ? "Campamento de verano" : "Cuota de ronda"}</Title>
        <p className={[u.title, p.figure].join(" ")}>{eur(sum)}</p><p className={a.strong}>{camp ? "Hasta el lunes 15 de marzo" : "Hasta el domingo 31 de enero"}</p></div></Top>
      <div className={[u.margin, a.body].join(" ")}>
        <section className={u.section}>
          <Title as="h2" size={27}>Cuánto pagas ahora</Title>
          <div role="radiogroup" aria-label="Cuánto pagas ahora" className={s.ways}>
            {option("next", camp ? "El primer plazo" : "Este plazo", camp ? "Queda otro de 190 € hasta el 30 de abril" : "Queda otro de 65 € hasta el 30 de abril", parts[0]!)}
            {option("all", camp ? "Todo de una vez" : "Todo lo que queda", camp ? "Los dos plazos en una transferencia" : "Los plazos 2 y 3 en una transferencia", total)}
          </div>
        </section>
        <section className={u.section}>
          <Title as="h2" size={27}>Haz la transferencia</Title>
          <ul className={p.slip}>
            {[["Titular", "Grupo Scout Brezo 214"], ["IBAN", "ES91 2100 0418 4502 0005 1332"], ["Importe", eur(sum)]].map(([l, v]) => <li key={l}><div><small>{l}</small><b>{v}</b></div><button type="button" aria-label={`Copiar ${l}`} className={p.copy}><Icon name="copy" /></button></li>)}
            <li className={p.reference}><div><small>Concepto</small><Title as="b" size={27}>{camp ? "CAM27-4KM-7RT" : "CUO27-3HD-9PX"}</Title></div><button type="button" aria-label="Copiar concepto" className={p.copy}><Icon name="copy" /></button></li>
          </ul>
        </section>
      </div>
      <div className={a.foot}><ButtonLink href="#" arrow>Ya la he hecho</ButtonLink></div>
    </main>
  );
}

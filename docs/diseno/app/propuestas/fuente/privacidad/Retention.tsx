import { Title } from "@/components/inside/pieces";
import { Page } from "./pieces";
import s from "./proposal.module.css";

const KEPT: readonly [string, string, string, string][] = [
  ["5", "rondas", "Ficha, documentos, salud y actividades", "Se borran antes si lo pides."],
  ["5", "rondas", "Firmas y quién ha consultado los datos", "Demuestran qué autorizaste. No se borran antes."],
  ["6", "años", "Pagos y recibos", "Las cuentas del grupo hay que guardarlas. No se borran antes."],
];

/** 45 · How long, as the big thing, and whether asking changes it. */
export function Retention() {
  return (
    <Page name="Tus datos y privacidad" title="Cuánto tiempo se guarda cada cosa" intro="Cuenta desde el último día en el grupo. Después, se borra.">
      <ul className={s.kept}>
        {KEPT.map(([n, unit, what, why]) => (
          <li key={what}><p className={s.time}><Title as="span" size={52}>{n}</Title><span className={s.unit}>{unit}</span></p><p className={s.what}><b>{what}</b><span className={s.small}>{why}</span></p></li>
        ))}
      </ul>
      <p className={s.small}>BORRADOR: plazos pendientes de revisión legal.</p>
    </Page>
  );
}

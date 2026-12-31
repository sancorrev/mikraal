import { Initial, Row, Title, WithBar } from "@/components/inside/pieces";
import { SquareLink } from "@/components/ui";
import u from "@/components/inside/inside.module.css";
import f from "@/app/(inside)/familia/family.module.css";
import { HERE } from "./pieces";

/** 43 · With more than one person, whose. It leads to the screens there already are. */
export function Whose() {
  return (
    <WithBar>
      <div className={[u.margin, f.page].join(" ")}>
        <SquareLink href={HERE} label="Volver" />
        <Title as="h1" size={44}>¿De quién quieres corregir un dato?</Title>
        <ul className={u.rows}>{[["Nora", "Tropa"], ["Mario", "Manada"]].map(([n, x]) => <li key={n}><Row href="/familia" lead={<Initial>{n!.charAt(0)}</Initial>} title={n} detail={x} /></li>)}</ul>
      </div>
    </WithBar>
  );
}

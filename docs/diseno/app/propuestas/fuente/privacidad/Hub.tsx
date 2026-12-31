import { Row, RowIcon, Section, Title, WithBar } from "@/components/inside/pieces";
import { Top } from "@/components/inside/activities/pieces";
import { Icon, type IconName } from "@/components/ui";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import { HERE } from "./pieces";

/** 43 · Everything the family can do with its data, by what it wants and not by the name of the right. */
export function Hub({ waiting }: { waiting: boolean }) {
  const row = (href: string, icon: IconName, title: string, detail?: string) => <li><Row plain href={href.startsWith("/") ? href : `${HERE}/${href}`} lead={<RowIcon low name={icon} />} title={title} detail={detail} /></li>;
  const list = [u.rows, u.rowsPlain].join(" ");
  return (
    <WithBar>
      <Top href="/familia" back name="Familia"><Title as="h1" size={44}>Tus datos y privacidad</Title></Top>
      <div className={[u.margin, a.body].join(" ")}>
        {waiting && (
          <Row className={a.asks} href={`${HERE}/peticion`} title="Has pedido la baja de Nora" detail={<span className={a.state}><Icon name="clock" size={18} /><span>El grupo tiene hasta el 5 de diciembre</span></span>} />
        )}
        <Section title="Ver y corregir" className={u.tight}>
          <ul className={list}>
            {row("copia", "download", "Llevarte una copia", "Para leer y para pasar a otro sitio")}
            {row("de-quien", "pencil", "Corregir un dato", "El grupo revisa el cambio")}
            {row("de-quien", "document", "Lo que has autorizado", "Y cambiar tu respuesta")}
            {row("de-quien", "eye", "Quién ha visto la ficha de salud")}
          </ul>
        </Section>
        <Section title="Dejar el grupo o mikraal" className={u.tight}>
          <ul className={list}>
            {row("quien-se-va", "signOut", "Darse de baja del grupo", "Puedes pedir también que borren los datos")}
            {row("eliminar", "ban", "Eliminar tu cuenta", "Dejas de entrar en mikraal. En el grupo no cambia nada")}
          </ul>
        </Section>
        <Section title="Para saber más" className={u.tight}>
          <ul className={list}>
            {row("cuanto-tiempo", "clock", "Cuánto tiempo se guarda cada cosa")}
            {row("aviso-legal", "document", "Privacidad")}
            {row("aviso-legal", "document", "Aviso legal")}
            {row("aviso-legal", "document", "Cookies")}
          </ul>
        </Section>
      </div>
    </WithBar>
  );
}

import { Title } from "@/components/inside/pieces";
import { Button, ButtonLink, Icon, type IconName } from "@/components/ui";
import a from "@/components/inside/activities/activities.module.css";
import { HERE, Lines, Page } from "./pieces";

const sign = (icon: IconName, text: string) => <p className={a.sign}><Icon name={icon} /><span>{text}</span></p>;

/** 47 · How a request goes. */
export function Request({ state }: { state: string }) {
  const erases = state === "aceptada" || state === "borrada";
  const title = erases ? "Baja y borrado de los datos de Nora" : "Baja de Nora";
  const page = { name: "Tus datos y privacidad", title };
  if (state === "aceptada") return (
    <Page {...page} top={sign("check", "Aceptada")}>
      <Lines lines={[{ icon: "calendar", text: "El último día de Nora en el grupo es el domingo 15 de noviembre." }, { icon: "ban", text: "Sus datos empezarán a borrarse el lunes 16. No se podrán recuperar." }]} />
      <ButtonLink href={`${HERE}/copia`} kind="quiet" trailing="download">Llévate antes una copia</ButtonLink>
    </Page>
  );
  if (state === "borrada") return (
    <Page {...page} top={sign("check", "Terminada")}><Lines lines={[{ icon: "ban", text: "La ficha, los documentos, la salud y las actividades de Nora ya no existen." }, { icon: "lock", text: "Las firmas y los pagos se guardan hasta que acabe su plazo. Nadie los ve en la app." }]} /></Page>
  );
  if (state === "rechazada") return (
    <Page {...page} top={sign("close", "No aceptada")} foot={<ButtonLink href={`${HERE}/irse`} center>Volver a pedirlo</ButtonLink>}>
      <section className={a.card}><Title as="h2" size={27}>El grupo dice</Title><p className={a.said}>Hemos hablado con las dos familias y Nora se queda hasta junio. Si cambiáis de idea, volved a pedirlo y lo hacemos.</p></section>
      <Lines lines={[{ icon: "person", text: "Contestó el grupo el jueves 12 de noviembre." }]} />
    </Page>
  );
  const other = state === "de-otro";
  return (
    <Page {...page} top={sign("clock", "Esperando al grupo")} foot={!other && <Button kind="quiet" center>Retirar la petición</Button>}>
      <Lines lines={[{ icon: "person", text: other ? "La envió Javier el jueves 5 de noviembre." : "La enviaste el jueves 5 de noviembre." }, { icon: "clock", text: "El grupo tiene hasta el 5 de diciembre para responder." }, { icon: "people", text: "Hasta que responda, Nora sigue en el grupo y no cambia nada." }, ...(other ? [{ icon: "lock", text: "Solo la puede retirar Javier. Si no estás de acuerdo, díselo al grupo." } as const] : [])]} />
    </Page>
  );
}

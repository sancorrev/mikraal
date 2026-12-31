import { Bar } from "@/components/inside/activities/pieces";
import { Highlighted, Title } from "@/components/inside/pieces";
import { Screen } from "@/components/Screen";
import { Button, ButtonLink, Icon, Mark } from "@/components/ui";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import { HERE, Lines } from "./pieces";
import s from "./proposal.module.css";

/** 48 · First what goes and what stays, and whom it leaves without anybody. It never says no. */
export function DeleteAccount({ state }: { state: string }) {
  const two = state === "dos-grupos";
  const alone = state === "unico-tutor";
  if (state === "confirmar") return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href={`${HERE}/eliminar`} name="Eliminar tu cuenta" />
        <Title as="h1" size={44}>¿Eliminamos tu cuenta?</Title>
        <p><Highlighted text="Dejará de existir la cuenta {email} y se cerrará la sesión en todos tus dispositivos." value="ana@ejemplo.test" placeholder="{email}" /></p>
        <p className={a.semibold}>No se puede deshacer.</p>
      </div>
      <div className={a.foot}><Button center>Eliminar mi cuenta</Button><ButtonLink href="/familia" kind="quiet" center>No, me la quedo</ButtonLink></div>
    </main>
  );
  return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href={HERE} back name="Tus datos y privacidad" />
        <Title as="h1" size={44}>Eliminar tu cuenta</Title>
        <p>Es tu forma de entrar en mikraal. No es lo mismo que darse de baja del grupo.</p>
        {alone && (
          <section className={[a.card, a.lila].join(" ")}>
            <div className={a.fact}><Icon name="attention" /><Title as="h2" size={27}>Nadie más responde por Mario</Title></div>
            <p>Mario seguirá en el grupo, pero nadie podrá firmar, pagar ni recibir sus avisos en la app. Si deja el grupo, pide antes la baja.</p>
            <ButtonLink href={`${HERE}/irse`} kind="white" arrow>Pedir la baja de Mario</ButtonLink>
          </section>
        )}
        {two && (
          <section className={a.block}>
            <Title as="h2" size={27}>Afecta a tus dos grupos</Title>
            {[["Brezo 214", "Nora y Mario"], ["Drago 77", "Tu ficha"]].map(([g, who]) => <div key={g} className={s.group}><p className={a.semibold}>{g}</p><p className={s.small}>{who}</p></div>)}
          </section>
        )}
        <Lines lines={[
          { icon: "signOut", text: "Dejas de entrar, en este móvil y en todos." },
          { icon: "people", text: two ? "Las fichas siguen en cada grupo, tal como están." : "Nora y Mario siguen en el grupo, con su ficha." },
          { icon: "bell", text: "No te llegarán más avisos ni correos de mikraal." },
          { icon: "again", text: "Podrás crear otra cuenta, pero el grupo tendrá que volver a invitarte." },
        ]} />
        <ButtonLink href={`${HERE}/copia`} kind="quiet" trailing="download">Llévate antes una copia</ButtonLink>
      </div>
      <div className={a.foot}><ButtonLink href={`${HERE}/eliminar/confirmar`} arrow>Continuar</ButtonLink><p className={s.small}>Te pediremos que entres otra vez, para saber que eres tú.</p></div>
    </main>
  );
}

/** Without a session: nothing here knows who it was. */
export function AccountDeleted() {
  return (
    <Screen foot header={<Mark onLight className={u.markIcon} />} actions={<ButtonLink href="/" kind="quiet" center>Ir a la portada</ButtonLink>}>
      <Title as="h1" size={52}>Tu cuenta ya no existe</Title>
      <p>Hemos cerrado la sesión en todos tus dispositivos. Los borradores que tenías en este también se han borrado.</p>
      <p>Si quieres algo de los datos que guarda el grupo, pídeselo directamente.</p>
    </Screen>
  );
}

import { Bar, Reading } from "@/components/inside/activities/pieces";
import { Title } from "@/components/inside/pieces";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import { HERE } from "./pieces";

const TEXT = "BORRADOR\n\nTexto de muestra. Lo tiene que escribir una persona profesional antes de abrir la app.\n\nQuién guarda tus datos: el grupo scout en el que inscribes a tu familia. mikraal los guarda por encargo del grupo.\n\nPara qué: para organizar la actividad del grupo, cuidar de quienes participan y avisar a sus familias.\n\nQué puedes pedir: ver tus datos, llevarte una copia, corregirlos y pedir que se borren, desde «Tus datos y privacidad».";
export function LegalText() {
  return (
    <main className={u.page}>
      <div className={a.form}><Bar href={HERE} back name="Tus datos y privacidad" /><Title as="h1" size={44}>Privacidad</Title><Reading text={TEXT} language="es-ES" /></div>
    </main>
  );
}

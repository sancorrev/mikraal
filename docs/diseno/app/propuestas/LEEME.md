# Propuestas: la app por dentro (15 a 19)

**Pendientes de aprobar (28 dic 2026). Nadie las programa hasta que Santiago dé el visto bueno.** Todas de un vistazo: [conjunto.png](conjunto.png).

| # | Pantalla | Imágenes, en [pantallas/](pantallas/) |
|---|---|---|
| 15 A | Inicio: una sola cola. Lo primero, en grande y con botón | `15a-inicio`, `15a-inicio-al-dia`, `15a-inicio-sin-cargar` |
| 15 B | Inicio: una franja de color por persona | `15b-inicio`, `15b-inicio-al-dia`, `15b-inicio-sin-cargar` |
| 16 | Ficha de Nora | `16-ficha` |
| 17 | Documentos de Nora, con uno rechazado | `17-documentos` |
| 18 | Entregar un documento | `18-entregar`, `18-entregar-subiendo`, `18-entregar-error` |
| 19 | Consentimiento de imagen | `19-consentimiento`, `-elegida`, `-sin-derecho`, `-firmado` |

Cada imagen es lo que se ve al abrir, a 390 × 844 y 2×. Si hay que desplazarse, `…-entera.png` enseña toda la pantalla.

## Qué decide el usuario

1. **Inicio, A o B.** Recomiendo la **A**: dice qué hacer primero, respeta el orden del paquete 09 (lo vencido y lo más urgente, arriba) y aguanta igual con uno o con cuatro hijos. La B se entiende muy bien con dos, pero esconde qué corre más prisa, crece mucho con tres, obliga a repetir lo que vale para varios hijos («Nora y Mario») y quita el selector que pide el paquete 09. Si gusta la B, hay que cambiar ese paquete.
2. **Barra inferior con dos destinos: Inicio y Familia.** Es lo que existirá con los paquetes 00 a 06. Los documentos se abren desde el inicio o desde la ficha. Calendario, Pagos y Avisos entrarán con sus paquetes; con cinco, el icono irá encima de la palabra.
3. **Firmar en dos toques:** elegir respuesta y «Firmar». Evita firmar sin querer; la alternativa es que cada opción firme al tocarla.
4. **Ficha: enseñar ya «pagar» y «recibir avisos»** entre lo que puede hacer cada tutor, aunque esas partes lleguen después. Propongo que sí: son derechos que el grupo ya fija.

## Reglas que fijan estas pantallas

- **Lo que te toca lleva fondo; lo que está en manos del grupo, no**, y lleva reloj. Siempre con palabra.
- Si un área falla se dice «al menos 3 cosas» y nunca «Estás al día». Si falla y no hay nada más, el titular será «Falta algo por cargar».
- A partir de cuatro pendientes, la A enseña tres y «Ver los 6 pendientes». Con una sola persona no hay selector.
- «Enviar otra vez», en el inicio, abre 17, donde está el motivo.
- En 19 el botón va después del texto y no fijo abajo: lo pide el paquete 06 y manda sobre la guía. «Sí» y «No» son idénticos hasta que se elige.
- El título del pendiente es el nombre del documento tal cual, y lo que hay que hacer va debajo: los nombres los pone cada grupo y no se pueden meter en una frase.

## Componentes nuevos

Barra inferior · selector de persona · pendiente destacado y fila de pendiente · fila en manos del grupo · aviso de área sin cargar · tramos «3 de 4» · tarjeta de rechazo con motivo · persona con lo que puede hacer · foto de página, con progreso y error · par de respuestas · texto de lectura (18/28).

## Datos que faltan en el contrato

Nada de esto está dibujado como si existiera:

- **Inicio:** no llegan la sección de cada hijo, la ronda ni el motivo del rechazo. Por eso se dice «Mira el motivo».
- **Lista de hijos (Familia, segunda tanda):** `Child` no trae el estado de la documentación que pide el paquete 03; habría que pedirla hijo a hijo.
- **Lista de documentos:** no trae cuándo se aprobó lo entregado; solo está en el detalle.
- **Texto para firmar:** no trae un resumen aparte. Qué se autoriza, para qué y cuánto dura tienen que estar en el propio texto. El de la imagen es la muestra BORRADOR del repositorio.

La ficha (16) junta dos llamadas: ficha y documentos. Quién revisa (18) sale del detalle del documento.

## Comprobado

Sin cortes a 360 y a 390, ni con la letra al 200 % a 390; todo lo pulsable, de 48 o más. Con letra grande, la barra y los botones dejan de ir fijos y la pluma se quita, para que no quede detrás del texto. Contrastes: blanco sobre `morado` 5,0 y sobre `morado-oscuro` 9,6; `tinta` sobre `lila` 11,6; `tinta-suave` sobre `gris` 5,9 y sobre `gris-medio` 4,9; círculo sin marcar 3,1. No se ha probado con lector de pantalla ni en móviles reales.

Las fotos de la 18 son dibujos sin datos. Para repetir las capturas: `node fuente/capturar.cjs [carpeta] [ancho] [letra] [escala]`; `conjunto.png` es la captura de `fuente/conjunto.html`.

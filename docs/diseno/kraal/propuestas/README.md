# Actividades en la web del kraal

**Pendiente de aprobar solo el móvil.** El 30 de diciembre de 2026 el usuario aprobó las pantallas a falta de dos arreglos: las personas, que son ya la lista del Censo (S421), y los botones, que ocupaban media tarjeta. No lo programes hasta que los vea. Paquete [12](../../../paquetes/12-calendario-y-actividades.md). De un vistazo: [conjunto-actividades.png](conjunto-actividades.png). La app de familias, en su [tanda 4](../../app/propuestas/README.md#tanda-4-35-a-38-calendario-y-actividades).

Está montado con los componentes reales de `web/kraal` y datos inventados. Los bocetos de `fuente/` no son código de la web: sirven para decidir. Capturas en [pantallas/](pantallas/), en `claro`, `oscuro` y `movil`.

| Pantalla | Imágenes |
|---|---|
| Inicio, con las próximas actividades | `0-inicio` |
| Lista de actividades | `1-lista` |
| Una actividad y quién va | `2-actividad`, `2-recordado`, `2-lista-de-espera`, `2-reunion`, `2-cancelada` |
| Ofrecer plaza, cambiar plazas y cancelar | `2-dialogo-ofrecer`, `2-dialogo-plazas`, `2-dialogo-cancelar` |
| Crear, borrador y publicar | `3-nueva`, `3-borrador`, `3-dialogo-publicar` |
| Editar algo ya firmado, y lo que firmará la familia | `3-editar-firmada`, `3-autorizacion` |
| Lo que ve un scouter, e inscribir en el momento | `4-monitor-lista`, `4-monitor`, `4-dialogo-inscribir` |

## Reglas que propone

- **Lista:** el día manda, como en la app. «Cómo va» dice una sola cosa, la más urgente: plaza por ofrecer, firmas por llegar o todo firmado. El color cálido solo sale a quien puede hacer algo.
- **En el móvil**, los inscritos son la lista del Censo: iniciales, sección a la derecha y lo que falta. «Inscripción hecha por el kraal» solo se dice cuando es así. Las actividades son la misma lista, con el día en el sitio de las iniciales, y en el inicio igual.
- **Una actividad:** primero quien no ha firmado. Una franja con «Recordar a 5 familias» lo resuelve de una vez, una vez al día (S414).
- **Fichas de salud en un bloque aparte, no en una columna** (S417).
- **Lista de espera:** «Ofrecer plaza» solo cuando elige la coordinación y hay plaza libre.
- **Crear y editar:** al lado se ve cómo lo verá la familia. Lo que ya no se puede cambiar deja de ser un campo.
- **Cambiar algo firmado** avisa antes de guardar de cuántas firmas dejan de valer, y el botón pasa a «Guardar y pedir las firmas».
- **Un scouter** ve a su sección, no gestiona, y su acción principal es «Inscribir» (S406). Los totales son de toda la actividad y se dice.
- **Inicio:** las cuatro próximas con inscripción. Se toca la fila entera y lo que falta se lee en ella: sin botones. Al abrirla, lo primero es resolverlo.
- **Sin botones con marco dentro de una tarjeta o una fila.** «Editar» y «Cambiar plazas» son el pie de los datos de la actividad; «Ofrecer plaza», texto al final de la fila. Se ven ligeros y se siguen tocando en 48 px. Cancelar va aparte, al final.
- **Los datos de la actividad**, uno por línea y con su nombre a la izquierda. Las plazas no se repiten: están en las cifras.
- El bloque morado con la fecha es el único de la pantalla. Se suma a los sitios que admite la [guía](../../guia-web-kraal.md).

## Datos que faltan en el contrato

**Dibujado, y hay que añadirlo antes de programar.** Son datos nuevos, sin romper nada:

- **Cuántas firmas faltan** en `ActivitySignupSummary`. Hoy `incomplete` mezcla firma y pago: en una actividad con precio contaría a todos hasta el paquete 13. También lo necesita un scouter, que no recibe a los de otras secciones.
- **Ver la autorización antes de guardar.** Hoy solo se puede ver la de una actividad guardada. Si no se añade, la vista previa dirá que se actualiza al guardar.

**Depende del paquete 13:** la columna del pago, y «completas».

## Comprobado

- Sin errores y sin salirse de la pantalla: a 1440 en claro, a 1440 en oscuro y a 390. Con la letra al 200 % a 1440, el inicio, la lista, las fichas y editar.
- Los bocetos pasan la revisión de tipos con los componentes reales.

**Sin comprobar:** lector de pantalla, uso solo con teclado, móviles reales, Safari y contrastes medidos, aunque los colores son los tokens ya aprobados. Sin dibujar: carga, error y vacío, que usan los componentes que ya hay.

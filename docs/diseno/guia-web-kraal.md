# Guía de diseño de la web del kraal (gestión de familias)

> **El aspecto es el de la app de familias (28 dic 2026).** Colores, letras, esquinas y botones salen de [tokens-kraal.json](tokens-kraal.json), que apunta a los de la app, y valen las «Reglas del estilo» de [app/guia-app.md](app/guia-app.md): solo morado, sin bordes ni sombras, esquina recta abajo a la derecha y todo lo pulsable de 48 o más. De esta guía siguen valiendo el marco, la navegación y los patrones. **Ya no valen** el botón y la barra en negro, los bordes, las alturas de 40 y 32, la cabecera `overline`, `radius-lg` ni el aspecto de las imágenes de abajo.

Aquí trabajan la coordinación, la secretaría y la tesorería con lo que envían las familias. Solo se construye lo relacionado con familias.

Referencias: [censo](pantallas/kraal-censo.png), [ficha de educando](pantallas/kraal-ficha-educando.png), [actividad](pantallas/kraal-actividad.png) y [tesorería](pantallas/kraal-tesoreria.png). Valen las reglas de color, estados, textos e iconos de [guia-familias.md](guia-familias.md); esto es lo que cambia en escritorio.

## Marco

- Navegación lateral de `sidebar-width` sobre fondo gris, con el grupo y la ronda arriba y la persona con su cargo abajo. Contenido en un panel claro con esquinas `radius-lg`.
- Barra superior con la ruta («Censo / Tropa / Lucía Herrero Campos») y, a la derecha, la campana y **una** acción principal en negro («Pedir documento»).
- Contenido hasta `content-max`; formularios y textos, hasta `reading-max`.
- Por debajo de 1200 px la navegación pasa a un menú. Debe poder usarse desde un móvil: muchos scouters aprobarán solicitudes desde ahí.

## Navegación de esta fase

Solo se enseñan los destinos que existen, sin enlaces muertos ni «Próximamente»:

| Destino | Contenido | Paquete |
|---|---|---|
| Solicitudes | Bandeja única: inscripciones y cambios por revisar | 04, 05 |
| Censo | Educandos con sus tutores y el estado de su documentación; ficha | 03, 05 |
| Familias | Tutores, invitaciones y estado de la app | 03 |
| Documentos | Tipos de documento que se piden | 05, 06 |
| Comunicación | Avisos y tablón | 11 |
| Actividades | Actividades e inscritos | 12 |
| Pagos | Justificantes por revisar | 13 |
| Ajustes del grupo | Enlace de inscripción, secciones, plazas, ronda | 04, 10 |

Cada persona ve los destinos que su cargo permite.

## Patrones

- **Bandeja de revisión:** lista a la izquierda (lo más antiguo primero) y detalle a la derecha. Al resolver una, se abre la siguiente. Filtros por tipo y sección.
- **Comparar un cambio:** valor actual y valor propuesto, uno al lado del otro, con lo que cambia marcado con palabra y no solo con color. Acciones: «Aprobar cambio», «Ajustar y aprobar», «Rechazar». Rechazar exige un motivo, que lee la familia: se avisa de ello junto al campo.
- **Tabla:** cabecera `overline`, filas de 56 px, chips de estado que no se solapan con la columna siguiente (en la imagen del censo sí lo hacen: corregirlo truncando el detalle y mostrándolo completo en la ficha). Selección múltiple con barra de acciones negra.
- **Alturas:** `control-md` (40 px); filtros, `control-sm` (32 px). En pantalla táctil, 44 px.
- **Datos de salud:** nunca en tablas, bandejas ni buscadores. Solo en la ficha, tras abrir el bloque, con el aviso de que la consulta queda registrada.

Base técnica: shadcn/ui con los tokens de mikraal. No se usa su tema por defecto.

# Diseño de la app de familias

Estilo aprobado por Santiago en diciembre de 2026. **Manda sobre cualquier otra guía o imagen del repositorio** en lo que se ve en la app. Si un paquete contradice una pantalla en reglas, permisos o datos, manda el paquete y se avisa.

- [pantallas/](pantallas/): las 14 pantallas a 2×, sobre un ancho de 390. Es lo que hay que conseguir.
- [fuente/](fuente/): el HTML de cada una, para leer medidas, textos y colores exactos. Es una referencia, no código para portar: lo que va entre `{{ }}` son estados.
- [tokens-app.json](tokens-app.json), [hojas.svg](hojas.svg) y los logotipos acabados en `-morado` de [logos/](../logos/README.md).
- [iconos/](iconos/): los de la PWA. El de máscara y el de Apple van a sangre, sin esquinas redondeadas: las pone el sistema.
- [animacion/animacion-bienvenida.md](animacion/animacion-bienvenida.md): el movimiento de la bienvenida.
- [propuestas/](propuestas/README.md): pantallas de dentro de la app (15 a 19), **aprobadas el 28 de diciembre de 2026**, con la alternativa A para el inicio. Ahí están también sus reglas y componentes.
- **Tanda 2 (20 a 26, y las variantes de titular): aprobada el 28 de diciembre de 2026.** Está en la misma carpeta, con sus reglas y los datos que faltan en el contrato.
- **Tanda 3 (27 a 34: salud, cambios de datos, renovación y avisos): aprobada el 29 dic 2026**, con la 28 B. Lo decidido, en su README.

Los nombres, correos y grupos de las imágenes son ejemplos.

## Reglas del estilo

- **Solo morado**, con sus tonos, gris muy claro, blanco y `tinta` para el texto. Ni naranja ni negro puro.
- **Sin bordes ni líneas.** Las cosas se separan con color y espacio. Sin sombras ni degradados.
- **Curvas pequeñas:** controles 8, tarjetas 12, paneles 16.
- **La esquina recta.** Botones, campos y opciones llevan 8 en tres esquinas y **0 en la de abajo a la derecha**. Es el rasgo propio de la app: no lo «corrijas». Las tarjetas y los botones cuadrados de volver, cerrar y editar llevan las cuatro iguales.
- **La casilla activa del código** es al revés: recta salvo la de abajo a la derecha, que es 18, sobre `lila`.
- **Titulares grandes**, uno por pantalla, en forma de pregunta cuando se pide algo.
- **Hojas en la esquina** ([hojas.svg](hojas.svg)): la hoja del mosaico repetida, más pequeña cuanto más lejos de la esquina, y tono sobre tono para que apenas se note. Sobre morado van arriba a la derecha, más oscuras que el fondo, así que el blanco se lee encima a cualquier tamaño. Sobre blanco van en `lila`, justo encima del botón, y solo ocupan el alto que sobra. Sustituyen a las plumas grandes de las imágenes de referencia (S393).
- El mosaico de teselas solo sale en la bienvenida, donde se mueve, y en la solicitud enviada, donde está quieto. No lleva plumas ni el logotipo (S391), aunque la imagen de la 14 sí tenga una.

## Medidas

- Margen lateral de 24 en todas. En algunas imágenes el pie o las tarjetas están a 20: usa 24.
- La acción principal va fija abajo, por encima de la barra del sistema y del teclado. El contenido se desplaza sin quedar tapado.
- Las imágenes no llevan barra de estado: `viewport-fit=cover` y `env(safe-area-inset-*)`. Alturas en `dvh`, no en `vh`. Los fondos morados y los mosaicos llegan hasta arriba del todo.
- Ancho de 360 a 430 sin cortes. Desde 600, la app va centrada en una columna de 430 sobre fondo `gris`; no hay diseño de escritorio. En pantallas bajas se desplaza el contenido; en la bienvenida se quitan filas del mosaico por abajo, nunca los botones.

## Pantallas y recorrido

| # | Pantalla | Al avanzar | Qué tener en cuenta |
|---|---|---|---|
| 01 | Bienvenida | Crear cuenta → 03 · Ya tengo cuenta → 02 | Mosaico animado |
| 02 | Iniciar sesión | Entrar → provisional · Crear una cuenta → 03 | Mostrar y ocultar contraseña. Un solo mensaje de error, sin decir si falla el correo o la contraseña |
| 03 | Crear cuenta | → 04 | Mínimo 12 caracteres. Las dos casillas empiezan vacías y sin ellas no se activa el botón |
| 04 | Código del correo | → 05 | Seis cifras; teclado numérico; autocompletar y pegar. «Otro código» con cuenta atrás de 45 s. Cambiar correo → 03 |
| 05 | Tus datos | → 06 | El idioma se aplica al momento |
| 06 | Buscar grupo | Un resultado → 07 | Desde 3 letras, sin tildes. Estados: sin escribir, buscando, sin resultados, sin conexión |
| 07 | Ficha del grupo | Pedir plaza → 08 · Ya estoy dentro → provisional | Con el plazo cerrado no se puede pedir plaza y se explica. Solo datos públicos |
| 08 | ¿Para quién es la plaza? | Hijo o hija → 09 · Para mí → provisional | Paso 1 de 5 |
| 09 | ¿Cómo se llama? | → 10 | Paso 2. Hermanos es opcional |
| 10 | ¿Cuándo nació? | → 11 | Paso 3. Rueda de día, mes y año |
| 11 | ¿Quién cuida de…? | → 13 · Añadir o editar → 12 | Paso 4. Quien rellena ya sale, con sus datos |
| 12 | Añadir a una persona | Guardar → 11 | Sin barra de pasos. También edita y quita |
| 13 | ¿Está todo bien? | Enviar → 14 | Paso 5. Los lápices llevan a 09 y 11 y vuelven aquí. Pulsar dos veces envía una |
| 14 | Solicitud enviada | Ir al inicio → provisional | Sin volver atrás. Los estados salen de los datos |

**02, 03 y 04 son páginas del proveedor de identidad** (D8, 28 dic 2026), y recuperar la contraseña también. Ya no están en la app: sus filas de arriba cuentan el dibujo, y manda lo que sigue. Las imágenes mandan en su aspecto, con estos cambios (S247). 05 sigue en la app.

- **03** pide solo el correo: la contraseña se elige al abrir el enlace, y las dos casillas están en 05.
- **04** dice que abras el enlace que ha llegado, en vez de pedir seis cifras. Sin casillas ni botón morado: «Otro correo en 0:45» y «Cambiar correo».
- Si el correo ya tiene cuenta, se ve lo mismo: nunca se dice en pantalla.
- El kraal usa las mismas páginas: ningún texto da por hecho que quien entra es una familia.
- Un campo con el foco se pone `lila`; con un error, borde `tinta` y el texto debajo.

Las demás (recuperar, elegir contraseña, código, enlaces y errores) no tienen imagen: están hechas con estos componentes, y sus capturas en `web/family/e2e-real/__screenshots__`.

**Provisional** es una pantalla sencilla, con este estilo, que dice qué irá ahí y permite volver. **Sin diseñar todavía:** escanear QR, «Ya estoy dentro», inscripción «Para mí» y lo de dentro de la app que no esté en 15 a 26. No los inventes.

El borrador de la solicitud se guarda en cada paso y se retoma donde se dejó. El nombre de la persona («Nora») sale en los titulares desde el paso 3.

**La rueda de la fecha** se arrastra y se detiene en un valor, y también se puede tocar uno. Los días se ajustan al mes y al año. Con lector de pantalla, cada columna se cambia con los gestos de ajuste. La sección que aparece abajo sale de las secciones y edades del grupo, por año de nacimiento; si ninguna encaja, se dice que la solicitud irá a la lista de espera.

## Cargando, error y sin conexión

- **Cargando:** la forma de lo que va a salir, con bloques quietos en `gris` y el titular en `gris-medio`, y debajo del titular, «Cargando…». Sobre `morado`, los bloques van en `morado-oscuro`. Hay tres formas: lista, tarjeta y texto con sus dos respuestas.
- **Error:** el aviso y «Volver a cargar», con el margen de la pantalla.
- **Sin conexión:** se conserva lo que había y se dice de qué hora es. El aviso va arriba, o justo debajo de la parte morada: tiene que verse sin bajar.

## Movimiento fuera de la bienvenida

- Pulsar un botón lo encoge al 97 % en 120 ms.
- Entre pasos, desplazamiento lateral de 280 ms con la curva `(0.2, 0, 0, 1)`.
- Al cambiar de sección en 10, el nombre se funde en 200 ms. Casillas, interruptor y opciones cambian en 120 ms.
- Nada más se mueve. Con «reducir movimiento», cambios directos.

## Accesibilidad

- Contraste ya comprobado: blanco sobre `morado` 5,0; `tinta-suave` sobre `gris` 6,0; `tinta` sobre `lila` 11,6. **No** pongas texto blanco pequeño sobre `morado-claro` (3,6) ni sobre `morado-suave` (2,5).
- Corrige dos cosas de las imágenes: los valores lejanos de la rueda van en `tinta-suave`, no en `gris-control`; y las plumas grandes ya no se usan (S393).
- Letra en `rem` y zoom hasta el 200 % sin cortes, y **sin bloquear el zoom**: los campos y las tarjetas crecen a lo alto.
- Los campos llevan letra de 16 o más, para que el iPhone no amplíe la pantalla al escribir.
- Todo lo pulsable mide al menos 48. Volver, cerrar, editar y mostrar contraseña llevan nombre accesible. La barra se anuncia como «Paso 2 de 5».
- El error de un campo: icono, texto en `tinta` debajo y anillo de 2 en `tinta` alrededor, anunciado por el lector. Es el único caso con línea, junto con el foco de teclado. No depende del color.

## Tema oscuro

No está diseñado. La app va en claro aunque el móvil esté en oscuro, y los colores se usan por su nombre para poder añadirlo después.

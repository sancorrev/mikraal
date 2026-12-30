# Montar todo y probar la app

De cero a crear una cuenta y pedir plaza en un grupo, en tu ordenador y con datos inventados. Comprobado en Linux el 28 de
diciembre de 2026, con una copia recién descargada. Lo de responder a la salud y a los datos, pedir una
revisión, publicar un texto, pedir un documento, invitar y cambiar los ajustes, el 29.

Hay dos formas:

- **[Rápida](#rápida-solo-las-pantallas):** solo las pantallas, con respuestas inventadas. No necesita Docker ni Java.
- **[Completa](#completa-con-el-backend-de-verdad):** con el backend, la base de datos, el correo y el acceso reales, todo en
  tu ordenador.

## Qué instalar

| Programa | Para qué | Comprobar |
|---|---|---|
| Git | Descargar el proyecto | `git --version` |
| [Node](https://nodejs.org) 22 o posterior | La app y, en la completa, las páginas de acceso | `node -v` |
| pnpm 10 | La app. Con Node puesto: `npm install -g pnpm@10.28.0` | `pnpm -v` |
| [Docker](https://docs.docker.com/get-docker/) con Compose, **abierto** | Solo la completa | `docker compose version` |
| [Java 21](https://adoptium.net) (JDK) | Solo la completa: compilar el backend | `java -version` |
| `make` | Solo la completa. En Mac: `xcode-select --install` | `make -v` |

En Windows, trabaja dentro de [WSL 2](https://learn.microsoft.com/windows/wsl/install), también para descargar el proyecto.

Usa **Chrome o Firefox**. En Safari la forma completa no funciona: no guarda la cookie de la sesión en `http://localhost`.

## Descargar el proyecto

De momento el trabajo está en esta rama, no en `main`:

```bash
git clone -b claude/busy-cerf-1d5f08 https://github.com/sancorrev/mikraal.git
```

```bash
cd mikraal
```

Si ya lo tenías, ve a [Si ya lo tenías montado](#si-ya-lo-tenías-montado).

## Rápida: solo las pantallas

```bash
cd web
```

```bash
pnpm install
```

```bash
pnpm dev
```

Abre <http://localhost:3000>.

- **Entrar:** se abre un «proveedor de mentira», sencillo a propósito. Escribe `carla.molina@example.com`; no hay contraseña.
- **Crear cuenta:** en esa misma página, cualquier otro correo acabado en `@example.com`. No llega nada: pasas a «¿Cómo te llamas?».
  Las páginas de verdad, con el correo y la contraseña, solo están en la forma completa.
- <http://localhost:3000/simulador>: que el servidor vaya lento, falle o se quede sin conexión.
- **Dentro de la app:** entra con Carla y verás el inicio con lo pendiente de Nora y Mario. En `/simulador`, «Familia» elige otra
  situación (al día, un documento caducado, sin permiso, varios grupos, una invitación, tu propia ficha…) y te lleva al inicio.
  Las que empiezan por «Salud», «Datos» y «Revisión» enseñan las respuestas del grupo; «Renovación», cada paso de la próxima
  ronda; «Avisos», el tablón; y «Móvil», las notificaciones: activarlas, un iPhone, un móvil que las tiene bloqueadas…
- <http://localhost:3000/galeria>: todos los componentes.

Para parar, `Ctrl + C`.

**En el móvil**, con la misma wifi: `pnpm build` y después `pnpm start`. En el móvil, abre la dirección que sale en «Network».
Solo vale con la forma rápida.

## Completa: con el backend de verdad

### 1. Arrancar los servicios

Desde la raíz del proyecto:

```bash
make up
```

La primera vez descarga bastante y puede tardar varios minutos. Crea el archivo `.env` con contraseñas de prueba, compila el
backend y espera a que todo responda. Después, los datos inventados:

```bash
make seed
```

### 2. Arrancar la app

En otra terminal, desde la raíz:

```bash
cd web
```

```bash
pnpm install
```

```bash
MIKRAAL_DATA=api MIKRAAL_API_URL=http://localhost:8080 pnpm dev
```

Abre <http://localhost:3000>. Tiene que ser `localhost` y el puerto 3000: es la única dirección que acepta el acceso. Para
verla a tamaño de móvil, en Chrome: `F12` y el icono del móvil.

### 3. Crear una cuenta y pedir plaza

1. Pulsa **Crear cuenta**. Se abre la página de acceso, que está en otra dirección (`localhost:8180`).
2. Escribe un correo inventado que acabe en `@example.com`. No sale ningún correo de verdad.
3. Abre el buzón de pruebas, <http://localhost:8025>, y pulsa el enlace del mensaje **en el mismo navegador**. Vale
   60 minutos.
4. Elige una contraseña de al menos 12 caracteres.
5. De vuelta en la app, rellena «¿Cómo te llamas?» y marca las dos casillas.
6. Busca **Brezo**, abre el grupo y pulsa **Pedir plaza**. Sigue los pasos hasta «Solicitud en marcha».

Para comprobar que ha llegado al grupo, desde la raíz:

```bash
docker compose -f infra/local/compose.yml --env-file .env exec postgres psql -U postgres -d mikraal -c "select name, status, submitted_at from groups.enrollment_application order by submitted_at desc nulls last limit 5"
```

La tuya sale con `submitted`. Para admitirla, entra en la [web del kraal](#web-del-kraal-responder-a-las-familias).

### 4. Entrar con una familia que ya está en un grupo

Pulsa **Ya tengo cuenta**. La contraseña de todas es la que pone en `SEED_PASSWORD`, en el archivo `.env`.

| Correo | Quién es |
|---|---|
| `ana.campos@example.com` | Madre de Lucía y Mario, en Brezo 214 |
| `javier.herrero@example.com` | Padre de Lucía y Mario |
| `sofia.navarro@example.com` | 18 años, lleva su propia ficha |
| `ivan.hernandez@example.com` | Padre de Noa, en Drago 77 |

Con Ana puedes ver el inicio y las fichas de Lucía y Mario, entregar un documento, retirar el envío, y leer y firmar. Si al
enviar un documento sale siempre «Falta por subir una foto», actualiza el proyecto y repite `make up`.

Con Sofía ves «Mi ficha»: sus documentos y quién puede actuar por ella.

Las cuentas del kraal (Marta, Pablo, Irene…) son para la [web del kraal](#web-del-kraal-responder-a-las-familias).

Una vez dentro, la sesión dura **30 días**, uses la app o no. Puedes cerrarla antes, aquí o en todos los dispositivos.

## Qué funciona ya y qué no

| Sí | Aún no |
|---|---|
| Crear cuenta, entrar y cerrar sesión, aquí o en todos los dispositivos | Notificaciones en el móvil: las pantallas están, pero en local no se envía ninguna |
| Buscar grupo y pedir plaza para un hijo | «Para mí» y «Ya estoy dentro» |
| Cerrar la app a mitad y seguir donde estabas | Cambiar la contraseña desde la app |
| Inicio con lo pendiente, ficha de cada hijo y sus documentos | |
| Entregar un documento, verlo en revisión y retirarlo | |
| Leer y firmar por uno o varios hijos, y descargar la copia | |
| Cambiar tus datos y el idioma | |
| Abrir una invitación desde su correo (<http://localhost:8025>), aceptarla o rechazarla, y cambiar de grupo | |
| Abrir el enlace de un grupo, aunque no salga en el buscador, y pedir plaza desde ahí | Escanear su QR desde la app |
| Llevar tu propia ficha y decidir quién actúa por ti | |
| Rellenar la ficha de salud, cambiarla y ver quién la ha abierto | |
| Pedir un cambio de datos, también de domicilio para varios hijos | |
| Revisar los datos cuando el grupo lo pide | |
| Renovar la próxima ronda, de una vez para todos los hijos | |
| Leer los avisos y el tablón, confirmar que se ha leído y elegir cómo te avisamos | |
| Ver el calendario, inscribir y firmar, esperar plaza, cancelar y llevarte el calendario con un enlace | |
| Ver lo que hay que pagar y a qué cuenta, enviar el justificante y descargar el recibo | Tarjeta y Bizum |
| **Kraal:** entrar, admitir, poner en espera o rechazar inscripciones, y revisar documentos | **Kraal:** todo lo demás (altas y bajas, cambiar lo que puede hacer cada tutor, abrir la renovación, enviar avisos…) |
| **Kraal:** responder a los cambios de salud y de datos, consultar el censo y pedir que revisen sus datos | |
| **Kraal:** crear documentos y textos para firmar, pedirlos, ver quién firmó, invitar a las familias, atender a quien dice que ya está en el grupo, y los ajustes del grupo | |
| **Kraal:** crear y publicar actividades, ver quién va y quién no ha firmado, recordarlo, ofrecer plazas, inscribir en el momento y cancelar | |
| **Kraal:** pedir pagos y cuotas, revisar justificantes, confirmar el plan de quien entra, anotar devoluciones y cambiar la cuenta | |

## Renovar la próxima ronda

La web del kraal todavía no puede abrir una renovación. No hace falta: el grupo **Drago 77** ya la tiene abierta en los datos
inventados, y con ella se prueba. En Brezo 214 aún no.

1. En la **app**, entra con `ivan.hernandez@example.com`, el padre de Noa.
2. En el inicio, donde pone «Renovar la próxima ronda», pulsa **Renovar**. Iván ya había empezado: contestó que Noa continúa y revisó sus datos. La
   app lo resume y sigue donde lo dejó: **Seguir con salud**.
3. Abre la ficha de salud de Noa, di si sigue igual y pulsa **Seguir**. Sin abrirla no se puede confirmar.
4. Si hay documentos que entregar, entrégalos o pulsa **Dejarlo para después**.
5. Lee cada texto y fírmalo. Ningún consentimiento viene marcado: se contestan de nuevo cada ronda.
6. En el resumen, mira que todo esté bien y pulsa **Terminar renovación**.

- **Dejarla a medias:** ciérrala en cualquier paso, cierra la sesión y vuelve a entrar. Sigue en el mismo paso.
- **Decir que no continúa:** hazlo antes de terminar. Vuelve con la flecha de arriba hasta «¿Quién continúa?» y elige **No
  continúa**. La app cuenta qué pasa, y puedes cambiar de idea.
- **Los demás casos** (dos tutores a la vez, quien no puede firmar, fuera de plazo) están en la
  [forma rápida](#rápida-solo-las-pantallas): `/simulador`, «Familia», las que empiezan por «Renovación».

## Avisos y tablón

La web del kraal todavía no los envía. Mientras, hay dos órdenes que lo hacen por ella. Escríbelas en otra terminal, desde la
carpeta `web` y con los servicios arrancados. Llegan a las familias de la Tropa de Brezo 214, así que Ana los recibe.

Un aviso de la sección, que envía Raúl, de la Tropa:

```bash
pnpm -s notice:kraal "Mañana quedamos a las 17:00 en el local."
```

Un anuncio en el tablón, que publica Marta y pide confirmar que se ha leído. Primero el título y después el texto:

```bash
pnpm -s announcement:kraal "Reunión de familias" "Será en el local. Os contaremos el calendario."
```

1. En la **app**, entra con Ana o recarga el inicio. En la barra de abajo, **Avisos** lleva un número: lo que no has leído.
2. Abre **Avisos** y pulsa el de la Tropa. Al volver, el número ha bajado.
3. Abre la reunión. **Añadir al calendario** descarga un archivo para tu calendario, y **Confirmar que lo he leído** se lo dice
   al grupo.
4. Arriba puedes elegir a uno de los hijos: con Mario, que está en la Manada, no sale lo de la Tropa.

### Cómo te avisamos

Está al final de **Avisos** y en **Familia**, «Tu cuenta». Se guarda al tocar cada casilla. Todo, menos los recordatorios, tiene
que quedarse con una de las dos: móvil o correo.

Los correos salen en el buzón de pruebas, <http://localhost:8025>. Entre las 22:00 y las 8:00 algunos esperan a la mañana.

**Las notificaciones en el móvil no se pueden probar en local.** Hace falta un par de claves que aún no existe, y la app lo dice:
«Por ahora avisamos por correo». Las pantallas se ven en la [forma rápida](#rápida-solo-las-pantallas): `/simulador`, «Familia»,
las que empiezan por «Móvil».

## Web del kraal: responder a las familias

Es otra web, para el equipo del grupo. Funciona a la vez que la app.

### Entrar, con el backend de verdad

Con los servicios arrancados (`make up` y `make seed`, como arriba), abre una terminal nueva en la raíz del proyecto:

```bash
cd web
```

```bash
MIKRAAL_DATA=api MIKRAAL_API_URL=http://localhost:8080 pnpm dev:kraal
```

1. Abre <http://localhost:3001> y pulsa **Entrar**. Mejor en otro navegador, o en una ventana de incógnito, si tienes abierta
   la app de familias: las dos comparten la entrada, y cerrar una sesión cierra la otra.
2. Escribe un correo de la tabla y la contraseña, que es la que pone en `SEED_PASSWORD`, en el archivo `.env`.
3. Te pide un **código de 6 cifras**. En la vida real lo da una aplicación del móvil. Aquí lo da esta orden, en otra terminal,
   desde la carpeta `web`:

```bash
pnpm -s code:kraal
```

Sale solo el número. Cambia cada 30 segundos: si no lo acepta, repite la orden y escribe el nuevo.

| Correo | Quién es | Qué puede responder |
|---|---|---|
| `marta.gil@example.com` | Coordina el grupo Brezo 214 | Todo |
| `irene.molina@example.com` | Coordina la Tropa | Inscripciones, tarjetas sanitarias y salud de la Tropa |
| `pablo.ruiz@example.com` | Secretaría | Documentos administrativos, cambios de datos, revisiones, documentos y textos, familias e invitaciones. Ni inscripciones, ni salud, ni ajustes |
| `elena.soto@example.com` | Tesorería | Los pagos: justificantes, cuotas, planes, devoluciones y la cuenta |
| `tomas.rivero@example.com` | Coordina el grupo Drago 77, en Canarias | Todo lo de su grupo |

Con la cuenta de una familia (`ana.campos@example.com`) verás que esta web no es para ella.

La sesión se cierra sola tras **2 horas** sin usarla, o **10** desde que entraste.

### Un recorrido completo

1. En la **app** (<http://localhost:3000>), pide plaza en Brezo para un hijo, como en el paso 3 de arriba.
2. En la **web del kraal**, entra con Marta. En **Solicitudes**, abre la inscripción y pulsa **Admitir**. Elige qué puede hacer
   cada tutor.
3. En la app, vuelve al inicio: ya sale tu hijo. Entrega su tarjeta sanitaria.
4. En la web del kraal, **Documentos**: ábrelo, mira el archivo y recházalo con un motivo. En la app verás el motivo y podrás
   enviarlo otra vez.

### Responder a un cambio de salud

1. En la **app**, entra con Ana. Abre la ficha de Lucía y, en su salud, envía un cambio (o rellénala, si está vacía) y fírmalo.
2. En la **web del kraal**, entra con Irene, que coordina la Tropa. En **Solicitudes**, abre **Cambios de salud** y elige a Lucía.
   Todavía no se ve nada de su salud: solo un aviso.
3. Pulsa **Abrir el cambio**. Desde ese momento queda apuntado que Irene lo ha abierto, y la familia puede verlo. Si sales y
   vuelves, tendrás que abrirlo otra vez, y se apuntará otra vez.
4. Compara lo que había con lo que envía la familia y elige:
   - **Aprobar cambio**, si está bien.
   - **Ajustar y aprobar**, para corregir algo antes. La familia verá qué has cambiado.
   - **Rechazar**, con un motivo que leerá la familia. Lo que había aprobado no cambia.
5. En la app, la ficha de Lucía ya tiene la respuesta, y en quién la ha abierto sale Irene.

«Sin contestar» no es lo mismo que «No»: quiere decir que la familia no ha dicho nada.

Para ver la salud sin que haya un cambio: **Censo**, elige a la persona y, abajo, **Abrir los datos de salud**. También queda
apuntado. Si entras con Pablo, en ese sitio solo pone quién puede verla.

### Responder a un cambio de datos

1. En la **app**, con Ana, abre la ficha de Lucía y pide cambiar su teléfono y su domicilio en el mismo envío.
2. En la **web del kraal**, entra con Pablo. En **Solicitudes**, abre **Cambios de datos** y elige a Lucía.
3. Verás cada dato como está y como lo pide la familia. Si alguien lo cambió entretanto, salen los tres valores.
4. **Aprobar cambio** lo aprueba todo y **Rechazar** no aprueba nada. Para aprobar solo una parte, **Ajustar y aprobar**: quita la
   marca de lo que no apruebas y escribe el motivo de cada uno.
5. En la app, Ana ve qué se aprobó y el motivo de lo que no.

### Pedir a las familias que revisen sus datos

1. En la **web del kraal**, con Marta o con Pablo, abre **Censo** y pulsa **Pedir que revisen sus datos**.
2. Elige si va a todas las secciones o solo a algunas, el último día para responder y el mensaje. Al lado ves lo que recibirá la
   familia por correo, como notificación y en la app.
3. Pulsa **Pedir la revisión** y confírmalo. El correo sale en el buzón de pruebas, <http://localhost:8025>.
4. En la **app**, con Ana, el inicio le pide que revise sus datos. Responde.
5. En la web del kraal, vuelve a **Censo**, **Ver las revisiones** y **Ver quién ha respondido**. Ahí está qué dijo cada familia y
   quién falta. Si pone **Sin rellenar** en salud, es que esa ficha está vacía; no es un «Sigue igual».
6. **Recordar a … familias** manda un correo a quien falta, una vez al día como mucho.
7. **Cerrar la revisión** la termina antes de tiempo. No se puede volver a abrir. Las respuestas se quedan.

### Publicar un texto para firmar

1. En la **web del kraal**, entra con Marta o con Pablo. En el menú, **Documentos**, y pulsa **Crear documento**.
2. Elige **Se lee y se firma**. Ponle nombre, por ejemplo «Prueba de firma», y una explicación. En **A quién se pide**, elige **Solo a
   algunas** y marca **Tropa**, que es la sección de Lucía. Pulsa **Crear documento** y confirma. Las familias todavía no lo ven:
   le falta el texto.
3. Pulsa **Escribir el texto** y escríbelo. Al lado ves cómo lo leerá la familia. Si el documento llegara también al
   Clan, donde hay personas adultas, te pediría una redacción para cada caso.
4. Pulsa **Publicar** y confirma. Desde ese momento no se puede cambiar: para corregirlo se publica otra versión.
5. En la **app**, con Ana, el documento sale entre los pendientes de Lucía. Si no lo ves en el inicio, pulsa **Ver los … pendientes**.
   Léelo y fírmalo.
6. En la web del kraal, **Censo**, abre a Lucía. En **Documentación de la ronda** pone quién lo firmó, cuándo y qué versión, y puedes
   descargar la copia.
7. Vuelve a **Documentos**, abre el tuyo y pulsa **Escribir otra versión**. Al publicar puedes marcar que firmen otra vez: si no lo
   marcas, la firma de Ana sigue valiendo; si lo marcas, le vuelve a salir pendiente.
8. Para terminar, pulsa **Archivar**. Deja de pedirse, y lo firmado se conserva.

Los textos que ya vienen (derechos de imagen y otros) ponen «BORRADOR» y son de muestra. No se pueden usar de verdad.

### Pedir un documento a varias familias

1. En la **web del kraal**, con Marta, abre **Censo**. **Documentación pendiente** deja a la vista a quien le falta algo.
2. Marca a dos o tres personas y pulsa **Pedir documento**. En el móvil, pulsa antes **Seleccionar**.
3. Elige cuál. Al lado pone a cuántas les falta. Quien ya lo ha entregado o firmado se queda fuera, y el diálogo dice quién es.
   Solo salen los documentos que tú puedes pedir para todas.
4. Pulsa **Pedir a las familias**. En la app les sale como pendiente, aunque no sea obligatorio.

Si alguien ha dicho que no a los derechos de imagen, lo pone debajo de su nombre en el Censo y lo primero en su ficha.

### Invitar a una familia

1. En la **web del kraal**, entra con Pablo y abre **Familias**. Pulsa **Invitación enviada** para ver a quién se espera.
2. Abre a **Pilar Pinto Lago**: se abre la ficha de su hija, Sofía. En **Quién puede actuar en su nombre** (en un menor, **Tutores**) pone a qué dirección se envió y hasta cuándo vale.
3. Pulsa **Reenviar**. Cambia la dirección si no era esa, marca que la has comprobado y pulsa **Enviar invitación**. El enlace de
   antes deja de valer.
4. El correo sale en el buzón de pruebas, <http://localhost:8025>. Quien lo abra tiene que entrar en la app con esa misma dirección.
5. ¿Te has equivocado? **Anular**, y el enlace deja de valer al momento. Después puedes volver a invitarla.

Para invitar a varias personas: márcalas en **Familias** y pulsa **Invitar**. Se ven todas las direcciones antes de enviar.

Quien pulsa en la app «Ya estoy en este grupo» sale en **Solicitudes**, **Peticiones de vínculo**. Que lo diga no prueba nada: habla
antes con la familia. Si coincide con alguien del censo, desde ahí se invita a sus tutores.

### Pedir un pago y revisar su justificante

No muevas dinero de verdad: la cuenta es inventada.

1. En la **web del kraal**, entra con Elena. Pulsa **Pedir un pago**, elige a Lucía Vega, escribe el concepto, el importe y la fecha, y
   confirma.
2. En la **app**, entra con `ana.campos@example.com`. En el inicio, ábrelo: verás la cuenta, el importe y el concepto que hay que poner.
3. Pulsa **Ya la he hecho**, elige una foto o un PDF cualquiera y pulsa **Enviar justificante**.
4. En la web, **Pagos** y **Justificantes**: compáralo y pulsa **Marcar pagado**, o **Pedir otro justificante** para ver qué lee la familia.
5. En la app, abre el pago y descarga el recibo.

Una **cuota** pide lo mismo a muchos: en **Pagos**, **Ver las cuotas** y **Nueva cuota**. Antes de crearla se ve cuánto pagaría cada uno.
Si después admites a alguien, su plan espera en **Planes de pago** hasta que Elena lo confirme.

### Cambiar los ajustes del grupo

1. En la **web del kraal**, entra con Marta y abre **Ajustes del grupo**, abajo en el menú. Solo lo ve la coordinación de grupo.
2. Pulsa **Plazo cerrado**, luego **Guardar cambios**, y confirma. En la app, al buscar Brezo ya no se puede pedir plaza.
3. Vuelve a poner **Plazo abierto** y guarda.
4. En **Plazas por sección**, marca o quita el tope. Sin tope y cero no son lo mismo: con cero, cada admisión avisa de que está completa.
5. **Copiar enlace** y **Descargar QR** son para dárselos a las familias. **Renovar** cambia los dos: los carteles que ya estén
   impresos dejan de valer.

### Solo las pantallas, con datos inventados

Desde `web/`, sin Docker:

```bash
pnpm dev:kraal
```

- <http://localhost:3001>: entra directamente, con solicitudes inventadas que puedes responder.
- <http://localhost:3001/simulador>: cambiar de cargo, o que el servidor falle, cierre la sesión o alguien se adelante.
- <http://localhost:3001/galeria>: los componentes.

## Si ya lo tenías montado

Desde la raíz del proyecto:

```bash
git pull
```

Con la forma rápida, basta con `pnpm install` en `web/` y arrancar la app otra vez. Si `pnpm typecheck` se queja de páginas que ya no
existen, borra `web/family/.next`: son restos de una compilación anterior. Con la completa, además:

```bash
make up
```

```bash
docker compose -f infra/local/compose.yml --env-file .env up -d --force-recreate --wait keycloak
```

La segunda vuelve a crear el acceso: se pierden las cuentas que hayas creado a mano y vuelven las de la tabla. Los datos de los grupos se
conservan, así que no hace falta repetir `make seed`. `make up` necesita ahora Node 22 o posterior, porque también prepara las
páginas de acceso.

## Direcciones útiles

| Qué | Dónde |
|---|---|
| App de familias | <http://localhost:3000> |
| Web del kraal | <http://localhost:3001> |
| Buzón de pruebas | <http://localhost:8025> |
| Backend, para ver si responde | <http://localhost:8080/health> |
| Administración del acceso (usuario `admin`, contraseña `KEYCLOAK_ADMIN_PASSWORD` del `.env`) | <http://localhost:8180> |

## Parar, seguir otro día y empezar de cero

Todo desde la raíz del proyecto. La app se para con `Ctrl + C`. Los servicios, sin perder nada:

```bash
docker compose -f infra/local/compose.yml --env-file .env stop
```

Para seguir otro día, `make up` y otra vez la app.

Para borrarlo todo y empezar de cero:

```bash
make clean
```

```bash
make up && make seed
```

**`make down` no sirve para seguir otro día:** guarda la base de datos, pero borra las cuentas que hayas creado en la página
de acceso, y ya no podrás entrar con ellas. Las de la tabla de arriba sí vuelven.

## Si algo falla

| Qué pasa | Qué hacer |
|---|---|
| `KEYCLOAK_APP_SECRET` o `KEYCLOAK_KRAAL_SECRET`, `is missing a value` | Tu `.env` es de antes de que hicieran falta. Copia de `.env.example` a tu `.env` la línea que nombra el mensaje y repite `make up` |
| `port is already allocated` o `EADDRINUSE` | Otro programa usa ese puerto. Hacen falta libres 3000, 3001 (la web del kraal), 5432, 8080, 8082, 8180, 8025, 1025, 9000 y 9001 |
| `Cannot connect to the Docker daemon` | Docker no está abierto |
| La app dice «Ahora mismo no podemos hacerlo» o «Algo ha fallado por nuestra parte» | Mira si <http://localhost:8080/health> responde. Si no, `make up` |
| «Crear cuenta» lleva a un «Proveedor de mentira» | Está con datos inventados: arráncala con las dos variables `MIKRAAL_…` |
| No consigues entrar | Mira que no sea Safari y que la dirección sea `localhost`, no `127.0.0.1` ni otra |
| Las páginas de acceso tienen el aspecto de Keycloak, no el de mikraal | Tu Keycloak es de antes: [Si ya lo tenías montado](#si-ya-lo-tenías-montado) |
| El enlace del correo ha caducado | Pulsa otra vez **Crear cuenta** con el mismo correo y te llega otro |
| No llega ningún correo | Hay un límite de cinco por hora para cada dirección. Usa otra, o vuelve a crear Keycloak con la orden de debajo de esta tabla |
| Te pide entrar otra vez antes de 30 días | La sesión dura 30 días desde que entras. Si acaba antes, tu Keycloak es de antes de fijar esa duración o se ha vuelto a crear desde que entraste. Lo primero se arregla volviéndolo a crear, con la orden de debajo de esta tabla |
| Un documento no se sube desde la app | Tu almacén es de antes de admitirlo: repite `make up`. La dirección tiene que ser `http://localhost:3000` |
| La web del kraal no acepta el código | Caduca en segundos: repite `pnpm -s code:kraal`. Si falla siempre, mira que el reloj de tu ordenador esté en hora |
| La web del kraal entra sin pedir nada | Está con datos inventados: arráncala con las dos variables `MIKRAAL_…` |
| No sabes qué le pasa al backend | `make logs` enseña lo que va diciendo |

Para volver a crear Keycloak, desde la raíz. Se pierden las cuentas que hayas creado a mano; las de la tabla vuelven:

```bash
docker compose -f infra/local/compose.yml --env-file .env up -d --force-recreate --wait keycloak
```

## Pasar las pruebas

No hace falta para probar la app. Desde la raíz, con los servicios arrancados: `make test` (backend) y `make bruno` (la API
entera). Desde `web/`: `pnpm test` y `pnpm e2e:real`, que necesita el puerto 3000 libre.
De la web del kraal: `pnpm e2e:kraal` y `pnpm e2e:kraal:real`, que necesita libre el 3001. No pases los dos `:real` a la vez.

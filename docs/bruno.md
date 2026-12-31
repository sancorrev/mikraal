# Colecciones de Bruno

Sirven para dos cosas: que una persona pruebe la API a mano abriendo Bruno y que CI compruebe que los recorridos completos funcionan. No sustituyen a los tests del backend.

## Estructura

```
bruno/
  family/         Todo /v1/family, una carpeta por paquete
  kraal/          Todo /v1/kraal, una carpeta por paquete
  journeys/       Recorridos: historias completas que cruzan las dos API
```

Son tres colecciones independientes, cada una con su `bruno.json` y su `environments/local.bru`. Las operaciones comunes (cuenta, sesión, archivos) van en la colección desde la que se usan.

Archivos `.bru` en texto plano, dentro del repositorio. Las carpetas y peticiones se numeran para que el orden sea el de ejecución: `04-enrollment/03-submit.bru`. Carpetas, ficheros, variables, scripts y comprobaciones van en inglés; el `name` y los `docs` de cada petición también, como el resto del código.

## Qué cubre cada colección

**`family` y `kraal`**, por cada operación:

- El caso correcto, comprobando el estado, los campos importantes y que **no** aparecen los prohibidos (por ejemplo, la nota interna en la API de familias).
- Un error de negocio, comprobando el `code` del `problem+json`.
- Un rechazo por permisos, con una persona que no debería poder.

Cada petición lleva un bloque `docs` con qué hace, quién puede usarla y qué paquete la define.

**`journeys`** (recorridos), con peticiones encadenadas:

| # | Recorrido |
|---|---|
| 01 | Una familia nueva se registra, busca su grupo, pide plaza, la coordinación la admite y la familia ve a su hija |
| 02 | Sección llena: lista de espera, admisión con confirmación expresa y rechazo |
| 03 | «Ya estoy en este grupo»: petición de vínculo, invitación y aceptación |
| 04 | Entregar la tarjeta sanitaria, rechazo con motivo, nueva entrega y aprobación; el inicio la muestra pendiente, en manos del grupo, rechazada y, al aprobarla, desaparece; el resumen de la coordinación sube al entregar y baja al decidir (09) |
| 05 | Firmar los consentimientos, cambiar la respuesta de imagen y descargar la copia; firmar quita el pendiente del inicio (09) |
| 06 | Ficha de salud: envío con la declaración, la coordinación corrige una dosis y la familia ve qué cambió, registro de consultas, cambio sin revisar con aviso y aprobación, con un push genérico que no dice que sea de la ficha (11); la secretaría no puede abrirla |
| 07 | Periodo de actualización: recordatorio genérico, «Todo sigue igual» para dos hijos con las fichas de salud abiertas y, en otro periodo, con cambios (la ficha abierta antes del periodo no cuenta); el inicio muestra «datos por confirmar» hasta responder (09) |
| 08 | Renovación de una educanda con dos tutores: la madre la empieza, el padre recibe «cambió» con lo que tenía cargado, recarga y la termina (ficha abierta antes de confirmarla, firmas de la ronda nueva, también de la madre); el inicio se queda sin la fila y la coordinación la ve renovada |
| 09 | Actividad de pago: inscripción y firma, el pago aparece en el inicio, justificante, verificación, la inscripción queda completa y recibo; se cancela y la tesorería anota la devolución (13) |
| 10 | Rover de 19 años: se gestiona solo, su familia también actúa por él, responde él mismo a sus derechos de imagen y le retira la firma |
| 11 | Lista de espera de una actividad y plaza ofrecida: push de cada paso sin decir qué actividad es, la plaza aparece en el inicio con su plazo, la familia firma y acepta; cambia el lugar, la coordinación se lo recuerda una vez al día y firma de nuevo; el grupo la cancela |
| 12 | Aviso a una sección: a quién llega, push en el móvil de la madre y correo al padre, los dos genéricos, lectura en la app y totales para el scouter. Después, un anuncio que sale de la cuenta de correo del grupo, su lectura confirmada, y esa cuenta que deja de funcionar: el correo sigue saliendo de mikraal y la coordinación recibe el aviso |
| 13 | Una familia nueva descarga una copia de sus datos, pide la baja de su hija, la secretaría la acepta con un último día y la madre elimina su cuenta: no puede volver a entrar y la ficha sigue en el grupo (14) |
| 14 | Aislamiento: Tomás (coordinación) e Iván (familia), de Drago, intentan cada operación sensible sobre Lucía, de Brezo; todo responde como si no existiera (14) |
| 15 | Entrar como un navegador: Ana pasa por el formulario de Keycloak, vuelve con la sesión en cookie, cambia algo desde la app y no desde otra web, sale, y ni la cookie antigua ni el proveedor la dejan entrar sin contraseña (02) |
| 16 | Las dos webs en un navegador: Carmen entra en la app de familias y después en la web del kraal, que vuelve a pedirle contraseña y código; ninguna sesión vale en la otra web, y salir de una cierra las dos (02) |
| 17 | Campamento en dos plazos: Ana lo paga entero con un solo justificante, la tesorería responde una vez, hay un recibo por el total y la inscripción queda completa; se cancela y se anotan las dos devoluciones (15) |
| 18 | El polar del grupo: Elena abre el pedido, Ana pide uno para Mario, cambia la talla y lo paga; Lucía no pide y no debe nada; Elena ve cuántos de cada talla encargar y lo entrega (15) |

Los recorridos que dependen de la fecha (cumplir 18, caducar, vencer) usan un reloj que se puede mover **solo en el perfil local**. Un test comprueba que ese endpoint no existe en producción.

## Entrar

- El inicio de sesión real usa el navegador y PKCE; solo lo hacen `journeys/15-browser-session` y `journeys/16-both-webs`. Para lo demás, en el Keycloak **local** hay un cliente `bruno` que admite usuario y contraseña. No puede existir en ningún otro entorno: la configuración de producción no lo incluye y un test lo comprueba.
- El segundo paso obligatorio de los cargos no se desactiva para Bruno: el cliente local genera el código con un secreto de prueba de la semilla. El realm local acepta también el código del intervalo siguiente, para que un código calculado al filo de los 30 s no falle (S73).
- La primera carpeta de cada colección entra con las personas de la semilla y guarda sus tokens: `token_ana`, `token_javier`, `token_troop_coordinator`, `token_secretary`, `token_drago`…
- **Cookies:** `make bruno` desactiva las que Bruno guarda por su cuenta (`--disable-cookies`), porque irían junto a los
  tokens y el backend rechaza las dos cosas a la vez. Las peticiones que usan la sesión del navegador la escriben en una
  cabecera. A mano, en la aplicación de Bruno, conviene desactivar también el envío de cookies.
- Para verificar un correo nuevo, el recorrido lee el mensaje en el buzón de pruebas local por su API.
- Las personas nuevas de cada ejecución (quien pide plaza, las familias de los recorridos) se crean con la cuenta de servicio local del backend (`backend_secret`, de `KEYCLOAK_BACKEND_SECRET` en `.env`) por la API de administración de Keycloak, ya con el correo verificado, y se borran al final. El registro completo por el formulario está en `journeys/01-new-family`.

## Reglas

- Las contraseñas de prueba van en `vars:secret` y se pasan con `--env-var` desde un `.env` que no se sube. Hay un `.env.example`.
- Nada de datos reales. Correos siempre `@example.com`.
- Los identificadores los genera un script previo a la petición y se guardan en variables. Ninguno se escribe a mano.
- Repetibles: ejecutar una colección dos veces seguidas da el mismo resultado. Cada ejecución crea sus propias familias con un sufijo único; `make bruno` no depende de borrar la base de datos.
- Las comprobaciones van en `assert` y `tests`. Una petición sin comprobación no cuenta.
- Lo que se actualiza mediante un evento se espera con reintentos y un límite, no con pausas fijas.
- Cada ejecución abre sus propios periodos de actualización y los cierra al final (`family/09-update-periods`,
  `kraal/09-update-periods`, `journeys/07-update-period`): las respuestas de una ejecución no estorban a la siguiente. La
  semilla trae un periodo abierto en cada grupo, con una respuesta y un recordatorio.
- Cada ejecución planifica su propia ronda 2028–29 en Brezo y la cancela al final (`kraal/11-rounds`). La renovación de
  la 2027–28 de la semilla se abre una vez y volver a abrirla devuelve lo mismo, así que la segunda ejecución da el mismo
  resultado. En Drago la semilla ya trae la renovación abierta.
- `family/11-renewal` abre también la renovación de la 2027–28 de Brezo (idempotente) y no completa ninguna: la segunda
  ejecución repite las mismas respuestas y el servidor las toma como ya guardadas. Completar va en
  `journeys/08-renewal`, con familias nuevas en cada ejecución.
- `kraal/13-withdrawals-and-reminders` da de alta a un educando nuevo en cada ejecución y tramita su baja (no se puede
  deshacer), y envía la fecha límite de la 2027–28 tal como está, para que la ejecución siguiente la encuentre igual. El
  recordatorio sale una vez al día por cuenta: en la segunda ejecución del día no manda ninguno y también está bien.
- Los avisos de `family/12-notices`, `kraal/14-notices` y `journeys/12-notice-to-a-section` se quedan: no se pueden
  retirar (S150). Cada ejecución registra un móvil con una suscripción inventada y lo borra. El push se mira en
  `GET /v1/dev/pushes`, que solo existe en local, y el correo en Mailpit; se espera hasta 20 s con reintentos.
- Las notificaciones automáticas también salen por la cola: el correo o el push se esperan con reintentos. El entorno local
  no tiene horas de silencio y agrupa lo de un segundo (`infra/local/compose.yml`, S167), para que Bruno pase a cualquier
  hora. `family/12-notices` deja las preferencias de Ana como estaban.
- Los anuncios de `family/13-board`, `kraal/15-board` y `journeys/12-notice-to-a-section` se retiran al final, y
  `kraal/16-email-account` y el recorrido dejan el grupo sin cuenta de correo. Usan el proveedor `local`, que no llama a
  nadie: el código `local-ok` conecta una que funciona y `local-revoked`, una que falla al enviar. No existe fuera de local.
- `kraal/20-payments` cambia la cuenta de Brezo por la misma, así que hay que ejecutarlo antes de diez minutos desde la entrada
  (S431). Cierra la cuota que crea y tramita la baja de la educanda que registra. Los pagos de `family/16-payments` y del recorrido 09
  acaban pagados.
- Las actividades que crean `kraal/18-activities`, `kraal/19-activity-signups`, `family/15-activity-signups` y
  `journeys/11-waiting-list` se cancelan al final, porque no se pueden borrar: siguen en el calendario como canceladas. Las
  de la semilla solo se leen.
- Mailpit guarda 10 000 mensajes (`infra/local/compose.yml`); por defecto son 500 y borra los más antiguos, lo que
  estropeaba las peticiones que cuentan correos. Mejor comparar el id del más reciente que un recuento.
- El reloj local no se mueve al 1 de septiembre de 2027 ni más allá: ese día empiezan las rondas nuevas de la semilla y
  la tarea del paso de ronda (cada 5 minutos) las abriría sin vuelta atrás. `journeys/00-environment` usa el 1 de junio.
- Los archivos de muestra están en `bruno/samples/` y son inventados (ver su README): una foto de tarjeta sanitaria con
  un EXIF de posición inventado que el servidor debe quitar, un PDF de una página y un «PDF» que empieza como un
  ejecutable. Se suben a la URL firmada con `body:file` y la ruta es relativa a la colección (`../samples/…`).

## Comandos

| Comando | Qué hace |
|---|---|
| `make bruno` | Las tres colecciones, con informe JUnit para CI |
| `make bruno C=journeys` | Solo una |
| `make load` | Prueba de carga de la renovación (paquete 10), sin Bruno: unos dos minutos, con contenedores propios. Mejor con `make down` antes |
| `make bruno-coverage` | Falla si una operación de `family.yaml` o `kraal.yaml` no tiene petición |

Por dentro, desde la carpeta de cada colección: `bru run -r --env local --env-var seed_password=… --reporter-junit …`. La versión de `@usebruno/cli` se fija en un `package.json`. El informe omite cabeceras y cuerpos (`--reporter-skip-all-headers`, `--reporter-skip-request-body`, `--reporter-skip-response-body`), para que no guarde tokens ni datos de salud.

Para usarlo a mano: abrir la colección en Bruno, elegir el entorno `local`, rellenar la contraseña de prueba y ejecutar primero la carpeta de entrada.
- `family/18-orders` y `kraal/22-orders` cierran el pedido que abren y cancelan lo que quede sin pagar. El recorrido 18 deja cada vez un pago
  pagado de Mario.
- `kraal/23-who-has-paid` deshace lo que marca como pagado y anula lo que apunta en ingresos y gastos. Lo anulado y lo deshecho no se borran.
- `family/17-your-data`, `kraal/21-rights-requests` y `journeys/14-isolation` piden y luego cancelan o rechazan, y dejan todo como estaba.
  Las dos que piden una copia de los datos de Ana gastan dos de las diez que una cuenta puede pedir al día: con más de cinco pasadas en un
  día, contestan `too-many-requests`. Aceptar de verdad va en `journeys/13-your-data`, con una familia nueva en cada ejecución.

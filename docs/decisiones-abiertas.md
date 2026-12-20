# Decisiones abiertas y supuestos

Los paquetes funcionan con el supuesto de la tercera columna. Cuando Santiago cierre una, cámbiala aquí y en el paquete afectado.

**Fuentes, de mayor a menor peso:** instrucciones de Santiago del 18 de diciembre de 2026 (monorepo, sin microservicios, foco en familias) → registro de decisiones y ADR-000/001 → «Requisitos funcionales» del 2 de noviembre → ADR-004 (solo *Propuesto*) → documento de producto v1.0.

## Hay que decidir

| # | Cuestión | Supuesto con el que se construye | Afecta |
|---|---|---|---|
| D1 | **¿Cómo llega una familia nueva a su grupo?** | **Aprobada el 19 dic 2026** (visto bueno al empezar el 04): buscador de grupos con una ficha pública mínima, `solo_enlace` por defecto y solo grupos verificados. Encontrar un grupo no da acceso a nada; solo permite pedir plaza | 03, 04 · cerrada |
| D2 | **Validez de lo que firma la familia por una persona de 18 a 21 años.** Está decidido que la familia puede seguir actuando por ella. Falta que asesoría legal confirme si basta o si hace falta una autorización suya | Los derechos de la familia continúan. Al cumplir 18 se pide a la persona que los confirme, sin bloquear nada mientras tanto. Cada firma guarda si esa autorización existía | 03, 06, 07 · **bloquea producción** |
| D4 | **Proveedor de identidad** (taller 5, sin resultado registrado): Keycloak, Zitadel o Cognito | Código contra OIDC estándar. Keycloak solo en local | 02 · **bloquea producción** |
| D5 | **¿Basta la firma de un tutor** con custodia compartida? | Sí: firma cualquiera con el derecho de firmar, como en las pantallas. Consultar con asesoría legal | 06, 12 |
| D6 | **Textos legales** (privacidad, condiciones, consentimientos): los redacta un profesional | Textos de muestra marcados «BORRADOR». Un control impide publicar en producción mientras quede alguno | 02, 04, 06, 07 |
| D7 | **¿La plaza en una actividad se reserva antes de pagar?** La pantalla dice «Paso 2 de 3 · Inscrita» al final; los requisitos dicen que aceptar ya firma y genera el pago | Aceptar reserva la plaza. «Completa» es autorización firmada y pago verificado | 12, 13 |
| D8 | **¿Las pantallas de crear cuenta y entrar son de la app o del proveedor de identidad?** El diseño aprobado las dibuja en la app; el paquete 02 manda abrirlas en el navegador del sistema, que es lo habitual con OIDC | Se construyen en la app tras la interfaz `Acceso`, con un adaptador de mentira. Salidas: un proveedor que admita pantallas propias, o llevar este mismo diseño a las páginas del proveedor. Se decide junto con D4 | 02 · **bloquea conectar las cuentas reales** |

## Cerradas el 18 de diciembre de 2026

- **Color de los avisos:** violeta, como en las pantallas. El naranja no se usa dentro de la app ni de la web del kraal.
- **De 18 a 21 años:** cuenta propia para gestionarse: inscribirse, documentar, firmar y pagar. Su familia puede **seguir actuando por ellos**; tener cuenta es una opción, no una obligación. Amplía los requisitos del 2 de noviembre, que dejaban fuera las cuentas de educando. Los menores siguen sin cuenta.
- **Monorepo**, sin microservicios.

## Supuestos técnicos

| # | Cuestión | Supuesto | Origen |
|---|---|---|---|
| S1 | Persona global o por grupo | La cuenta es única en toda la plataforma; la ficha de persona pertenece a cada grupo | Propuesta del ADR-004, sin aceptar |
| S2 | De dónde sale el grupo activo | De la sesión en servidor (por `sid` del token), que se cambia con el selector de grupo. Nunca de un parámetro | Adapta el ADR-004 (pedía un token nuevo) para no depender de un proveedor |
| S3 | Repositorios y BFF | Un repositorio. Dos BFF lógicos (`familia` y `kraal`) dentro del backend, sin desplegable propio. Se separarían si un equipo distinto llevara cada cliente, si necesitaran escalar o desplegarse por su cuenta, o al abrir una API pública | Recomendación del 18 dic; el taller 7 la confirma |
| S4 | Transporte de eventos | Outbox y entrega dentro del proceso | Taller 6 pendiente; la interfaz permite cambiarlo |
| S5 | Sincronización móvil | Familias solo necesita caché de lectura; no hace falta PowerSync. El modo sin conexión completo es de la app del kraal | Alcance de ARQ-02 |
| S6 | Una app o dos | Estos paquetes hacen la de familias. Nada impide sumar después el perfil del kraal | ARQ-02, pendiente |
| S7 | Clave de cifrado de salud | Una por grupo y ronda | ARQ-03 (aceptado); el ADR-004 propone una por grupo |
| S8 | Herramienta de monorepo | Gradle para backend y móvil, pnpm para web, un `Makefile` común. Sin Nx ni Turborepo | Simplicidad operativa (ADR-000) |
| S9 | Límites de archivo | PDF, JPG, PNG y HEIC de hasta 10 MB | Sin definir en las fuentes |
| S10 | Frontera entre módulos | Cada módulo son dos subproyectos de Gradle, `api` (comandos, consultas, eventos) e `impl`. Lo interno de otro módulo no está en el classpath de compilación, así que importarlo no compila; ArchUnit lo comprueba además | Paquete 00. Reversible: unir subproyectos no toca datos |
| S11 | Conexiones y migraciones | Un pool, un rol de aplicación, un rol dueño y un Flyway por módulo, más uno para `plataforma` (claves de datos, auditoría y eventos con error) | Paquete 00 |
| S12 | Dónde vive la auditoría | En `plataforma.auditoria`, de solo inserción, escrita desde cualquier módulo a través de `Auditoria`. `CLAUDE.md` la nombra en `plataforma` y en `acceso`; se elige `plataforma` porque todos los módulos auditan | Paquete 00. Mover la tabla sería una migración sencilla |
| S13 | Contratos generados | `familia.yaml` y `kraal.yaml` se suben al repositorio; `make test` falla si no están al día. Cada operación y tipo de los YAML de módulo lleva `x-publico` (`familia`, `kraal`, `comun` o `dev`) | Paquete 00 |
| S14 | Contrato frente a código | Sin generación de código: una prueba compara las operaciones del contrato con las rutas de Spring (ni de más ni de menos), y las pruebas de integración comprueban las respuestas | Paquete 00. Se puede sumar un validador de esquemas de respuesta más adelante |
| S15 | Almacenamiento S3 en local | RustFS (la imagen de MinIO ya no se publica en Docker Hub), con rutas de estilo *path* y región `us-east-1` | Paquete 00. Solo local |
| S16 | Keycloak local | El cliente `bruno` emite tokens de 30 minutos y un código TOTP vale dentro de sus 30 segundos aunque se repita. Solo en el realm local; el de la app sigue con 5 minutos | Paquete 00. Solo local |
| S17 | Tablas de personas en el 00 | `grupo` crea ya `persona`, `pertenencia`, `tutela` y `cargo` mínimas, con vigencia `desde`/`hasta`, para la semilla, los permisos y las pruebas de fuga. Los paquetes 03 y siguientes las amplían | Paquete 00 |
| S18 | Código anterior | Lo que había (tareas del kraal) está en `legado/`, fuera de los builds. Se puede borrar cuando se decida | Visto bueno del 18 dic |
| S19 | Alerta de un evento con error | Fila en `plataforma.eventos_error` (sin el contenido del evento) y registro `ERROR` con el prefijo `ALERTA`. Convertirlo en aviso real depende de la infraestructura, fuera de esta fase | Paquete 00 |
| S20 | Clave maestra | La clave local solo se acepta con los perfiles `local` o `test`. En cualquier otro, el backend no arranca hasta que haya un `AlmacenDeClaves` de KMS, que queda fuera (infraestructura en AWS) | Paquete 00. Protege los datos por defecto |
| S21 | Versión mínima de la app | Cabecera `Mikraal-App: android/1.4.0` o `ios/1.4.0` en toda `/v1/familia/**`. Falta o mal formada: 400 `version-app-requerida`. Anterior a la mínima de su plataforma (configuración `mikraal.app.version-minima`): 426 `version-no-admitida`, antes que la sesión. Una versión previa (`1.0.0-beta`) cuenta como anterior a la final | Paquete 01 |
| S22 | Idioma de la persona | El de cada petición sale de `Accept-Language` y cae a uno de los cuatro. El preferido, para lo que se envía fuera de una petición, se guarda con «Tus datos» en el 02. La API devuelve códigos, no textos | Paquete 01 |
| S23 | Catálogo de códigos de error | `contracts/errors.yaml` es la fuente; los generados lo llevan en `x-codigos-error`. Un código no se borra: se marca `retirado` | Paquete 01 |
| S24 | Eventos sin grupo | Los eventos de una cuenta (p. ej. `acceso.cuenta-creada.v1`) van en `outbox_cuentas` con la extensión `cuentaid` en lugar de `tenantid`. Solo los esquemas marcados `"x-ambito": "cuenta"` pueden publicarse así; el resto exige grupo | Paquete 02 |
| S25 | Datos de la cuenta | Correo, nombre, apellidos, teléfono, idioma y condiciones aceptadas en `acceso.cuenta_datos`, protegida por cuenta con RLS (`por_cuenta`). El correo y su verificación salen del token (`email`, `email_verified`), nunca del cuerpo. La ficha de persona de cada grupo es otra cosa (S1) | Paquete 02 |
| S26 | Cerrar todas las sesiones | El backend marca cerradas todas las sesiones de la cuenta al instante (`401 sesion-cerrada`) y pide al proveedor que cierre las suyas, lo que revoca los refrescos. Si el proveedor falla, las del backend quedan cerradas igualmente. En local, la cuenta de servicio `mikraal-backend` solo tiene `manage-users` y el ámbito `kc-admin-api` | Paquete 02 |
| S27 | Segundo paso | Se lee del claim `amr` del token: vale `otp`, `mfa` o `hwk` (`mikraal.seguridad.segundo-paso.amr`). Toda `/v1/kraal/**` lo exige antes de mirar la ruta (`403 segundo-paso-requerido`). El Keycloak local usa flujos propios cuyos autenticadores declaran `pwd` y `otp`. El proveedor de producción (D4) tiene que emitir `amr` | Paquete 02 |
| S28 | Condiciones en borrador | Mientras la versión empiece por `BORRADOR`, el backend no arranca salvo con `mikraal.condiciones.permitir-borrador`, que solo pone el perfil local. Es el control que pide D6 | Paquete 02 |
| S29 | Cabecera de versión en rutas comunes | Cuenta, sesión y condiciones no exigen `Mikraal-App` (las usa también la web), pero si llega se comprueba: una app antigua recibe 426 también ahí | Paquete 02 |
| S30 | Alta repetida | `POST /v1/cuentas` de una persona que ya tiene cuenta devuelve la suya (200) sin volver a validar el cuerpo. Un id ya usado por otra cuenta da 409 `conflicto` | Paquete 02 |
| S31 | Lo que hace el proveedor de identidad | Registro, verificación, recuperación y límites de intentos son pantallas del proveedor, no del backend. El Keycloak local limita los intentos al entrar, pero **su formulario de registro dice si el correo ya existe** y no limita los reenvíos ni las recuperaciones. Se acepta en local; el proveedor de producción (D4) tiene que cumplir los criterios del 02 y se comprueba a mano | Paquete 02 |
| S32 | Dónde viven los derechos de un tutor | La fuente es `grupo.derechos_tutor`, con historial (`desde`/`hasta`, origen `alta`, `coordinacion` o `titular`, quién y motivo). OpenFGA se sincroniza con eventos (`grupo.derechos-tutor-cambiados.v1`, `grupo.tutor-vinculado.v1`), pero quien retira un derecho no recibe respuesta hasta que OpenFGA lo refleja: el módulo reparte los eventos en el momento y lo comprueba. Si no se confirma, 503 `permisos-no-disponibles` y alerta; el cambio queda guardado y se aplica al repartir | Paquete 03 |
| S33 | Encontrar las invitaciones de una cuenta | Las invitaciones viven en el grupo con RLS. Para encontrarlas antes de estar en el grupo hay un índice `grupo.buzon_invitaciones` sin RLS con solo el id, el grupo y el SHA-256 del correo en minúsculas (`tables-without-group.yaml`). Se busca por el correo verificado del token y, al aceptar, la invitación se lee y se resuelve dentro de su grupo con la cuenta como actor | Paquete 03 |
| S34 | Correo de invitación | Solo el nombre del grupo y el enlace `mikraal://invitaciones/{id}`: ni el nombre del educando ni el de quien invita. Caduca a los 14 días. Reenviar anula la pendiente. Hasta el paquete 11, el enlace lo abre la app; el enlace web universal depende del dominio (infraestructura) | Paquete 03 |
| S35 | «No son mis hijos» | Estado extra `rechazada` de la invitación (`POST /v1/invitaciones/rechazar`), que la secretaría ve en la ficha (`invitacion-rechazada`). No vincula ni avisa a nadie más | Paquete 03 |
| S36 | Titular de 18 a 21 años | Puede aceptar su invitación desde el día en que cumple 18 en la zona del grupo, nunca por la edad de ronda. Al aceptar, sus tutores conservan los derechos que tenían; desde ese momento decide él (`PUT /v1/familia/yo/autorizaciones/{tutor}`) y la coordinación recibe 409 `derechos-los-decide-el-titular`. Sin cuenta de titular, decide la coordinación y su familia lo gestiona todo | Paquete 03 |
| S37 | Mayoría de edad | Una tarea del módulo (`mikraal.grupo.mayorias.intervalo-ms`, cada hora) publica `grupo.mayoria-de-edad-alcanzada.v1` una sola vez por educando. En el 03 nadie lo consume: no corta derechos. Lo usarán los avisos (11) | Paquete 03 |
| S38 | Alta manual de educandos | `POST /v1/kraal/educandos` (secretaría o coordinación de grupo), fuera de la lista del paquete: hasta la inscripción del 04 es la única forma de tener familias nuevas, y Bruno la necesita para ser repetible. Idempotente por id. Quedará para casos excepcionales. Sin fecha de nacimiento, el tutor; la del educando es obligatoria | Paquete 03 |
| S39 | Quién gestiona qué en el kraal | Ver el censo: scouters de la sección, secretaría y coordinación de grupo. Invitar, anular y dar de alta: secretaría y coordinación de grupo. Cambiar derechos: solo la coordinación de grupo, con motivo obligatorio. Lo que no ve responde 404, como si no existiera | Paquete 03 |
| S40 | Documento de custodia | El paquete pide poder adjuntarlo al cambiar derechos. Queda para el 05, que trae los archivos: hoy el cambio exige un motivo de texto | Paquete 03, pendiente en el 05 |

## Diferencias entre documentos ya resueltas

| Tema | Se sigue | Se descarta |
|---|---|---|
| Derechos de un tutor | Los seis de los requisitos: ver la ficha, actualizar documentación, firmar, pagar, recibir avisos, recoger | El derecho aparte «Ve datos de salud» de la pantalla de ficha. Va incluido en «ver la ficha» |
| «Cualquier tutor puede editar el perfil» | Cada tutor edita directamente sus propios datos de contacto y su idioma | Editar directamente los datos del educando, que pasan por solicitud de cambio |
| Secciones | Seis predefinidas y con nombre configurable: ardillas 4–5, castores 6–7, manada 8–11, tropa 12–14, esculta 15–16, clan 17–21 | Nombres y edades de las pantallas (lobatos, scouts, rovers; una esculta de 14 años), que son ejemplos |
| Patrullas y seisenas | No se construyen | Aparecen en las pantallas, pero no en los requisitos |
| Estado «Devuelto» de un pago | «Rechazado», con motivo | Viene de los recibos domiciliados; en el MVP solo hay transferencia |
| Medidas de la interfaz | Los tokens del sistema de diseño (tarjeta 16 px, botón 10 px, `h1` 28 px) | Los valores sueltos de las pantallas (12, 8 y 30 px), que varían de una a otra |
| `tokens.css` del sistema de diseño | El de este kit, generado desde `tokens.json` | El original: omite borde de controles, foco, espacios y radios, y pone el interletrado a cero |
| Tarjeta, Bizum, SEPA, becas y fotos | Fuera | Aparecen en el documento v1.0 y en los roadmaps |

# 02 · Registro y acceso

**Objetivo:** una persona adulta crea su única cuenta de mikraal, entra y sigue dentro. El kraal entra en la web con verificación en dos pasos.

**Depende de:** 00, 01 · **Módulo:** `acceso` · **Sesiones:** 3 (backend e identidad · app de familias · web del kraal)

## Reglas

- **Una cuenta por persona en toda la plataforma**, sirva para ser familia, scouter o ambas cosas en grupos distintos.
- Cuenta, persona y pertenencia son cosas distintas. La cuenta tiene identificador propio, separado del que le da el proveedor de identidad.
- Crear una cuenta **no da acceso a nada**: los vínculos llegan por invitación (03) o por inscripción (04).
- Solo se registran mayores de 18 años: familias, scouters y educandos de clan de 18 a 21 que quieran gestionarse a sí mismos. Los menores no tienen cuenta.
- La verificación en dos pasos es obligatoria para quien tiene un cargo y opcional para familias.

## Flujo de familias

1. **Bienvenida:** qué es mikraal en una frase. «Crear cuenta» y «Ya tengo cuenta». Si llega con una invitación o un enlace de grupo, lo dice («Te invita el Grupo Scout Brezo 214») y lo conserva durante todo el registro.
2. **Crear cuenta** (página del proveedor, como la 3): correo y contraseña. Confirma que es mayor de edad y acepta las condiciones; la información de privacidad se enlaza aparte, porque informarse no es consentir.
3. **Verificar el correo.** Se puede reenviar y corregir la dirección.
4. **Tus datos**, ya en la app: nombre, apellidos, teléfono e idioma.
5. **Sin vínculos todavía:** «Aún no estás en ningún grupo», con «Buscar mi grupo» (04) y «Tengo una invitación». Si hay una invitación pendiente para ese correo, aparece aquí sin buscar el mensaje.

También: entrar, recuperar la contraseña, cerrar sesión en este dispositivo o en todos.

## Técnica

- **Decidido (D8, 28 dic 2026):** crear cuenta, entrar, verificar el correo y recuperar la contraseña son páginas del proveedor, con el diseño de las pantallas 02 a 04. La contraseña no pasa por la app ni por el backend. Conectado el 28 de diciembre de 2026; las pantallas 02 a 04 de la app solo quedan con datos de mentira, hasta la parte 2.
- OpenID Connect con código de autorización y PKCE, por redirección. El intercambio y los tokens los lleva el servidor; al navegador solo llega la cookie de sesión. Las páginas del proveedor llevan los colores y el logotipo de mikraal.
- Proveedor tras una interfaz (D4). Ningún módulo salvo `acceso` conoce cuál es.
- Refresco con rotación. Las sesiones de la app y de la web, en cookie `HttpOnly`, `Secure` y `SameSite`.
- Se guarda qué versión de las condiciones aceptó y cuándo.

| Operación | Ruta |
|---|---|
| Completar el alta tras verificar | `POST /v1/cuentas` |
| Mi cuenta y mis datos de contacto | `GET`, `PATCH /v1/cuentas/yo` |
| Mis contextos (familia o kraal, por grupo) | `GET /v1/cuentas/yo/contextos` |
| Fijar el grupo activo | `PUT /v1/sesion/contexto` |
| En qué paso está el navegador, y cerrar esta sesión | `GET`, `DELETE /v1/session` |
| Ir al proveedor y volver | `POST /v1/session/sign-in`, `GET /v1/session/callback` |
| Cerrar todas las sesiones | `DELETE /v1/cuentas/yo/sesiones` |

Evento: `acceso.cuenta-creada.v1`.

## Web del kraal

Entrar, activar la verificación en dos pasos la primera vez y elegir contexto si hay varios. Una cuenta que no es del kraal ve «Esta web es para el kraal. Tus gestiones están en la app», sin más datos.

## Criterios de aceptación

- Un registro completo, con el correo ya abierto, lleva menos de 3 minutos.
- Registrarse con un correo que ya existe, o recuperar uno que no existe, muestra la misma respuesta que el caso normal: no revela quién tiene cuenta.
- Sin verificar el correo no se puede aceptar una invitación ni enviar una inscripción.
- Si la app se cierra durante la verificación, al volver continúa en el mismo paso y conserva la invitación.
- Quien tiene un cargo no entra en la web sin el segundo paso, ni llamando directamente a la API.
- Al cerrar todas las sesiones, el otro dispositivo pierde el acceso en cuanto caduca su token, que dura minutos.
- Enviar en la petición un grupo distinto del activo no cambia el grupo con el que se trabaja.
- Hay límite de intentos en entrar, recuperar y reenviar.

## Fuera

Entrar con Google o Apple, cuentas de menores y eliminar la cuenta (14).

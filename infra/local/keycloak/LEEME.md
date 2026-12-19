# Keycloak local

`mikraal-realm.json` se importa al arrancar `make arriba`. SOLO para local (D4: en producción el proveedor
está por decidir y el backend solo habla OIDC estándar).

- Usuarios: las cuentas de `infra/local/semilla/semilla.yaml`, con el mismo id (`idp_sujeto`). Una prueba
  comprueba que coinciden.
- Contraseña de todos: `SEMILLA_CLAVE` del `.env` (ver `.env.ejemplo`). Quien tiene cargo tiene además el segundo
  paso con el secreto `SEMILLA_TOTP`.
- Cliente `mikraal-app`: código de autorización con PKCE, para la app y la web.
- Cliente `bruno`: usuario y contraseña (más el código si hay segundo paso). **No puede existir en ningún otro
  entorno**: solo está en este fichero, que no se despliega.
- Los tokens duran 5 minutos y llevan la audiencia `mikraal-api` y el `sid` de la sesión. Los del cliente `bruno`
  duran 30 minutos, para que una ejecución larga de las colecciones no tenga que renovarlos.
- Solo aquí, un código TOTP se puede reutilizar dentro de sus 30 segundos (`otpPolicyCodeReusable`): las tres
  colecciones entran con las mismas personas casi a la vez.

## Paquete 02

- Flujos propios `mikraal navegador` y `mikraal concesion directa`: sus autenticadores declaran `pwd` y `otp`,
  y así el mapper `amr` dice en el token si se entró con segundo paso. Sin ellos el claim sale vacío.
- Cliente `mikraal-backend` (secreto `KEYCLOAK_BACKEND_SECRETO` del `.env`): solo cuenta de servicio con
  `manage-users` y el ámbito `kc-admin-api`, que pone la audiencia de la API de administración. El backend lo usa
  para cerrar todas las sesiones de una persona.
- Verificación de correo obligatoria; los correos salen a Mailpit (http://localhost:8025).

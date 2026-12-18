# Prompt: backend completo y colecciones de Bruno

Copia lo que hay bajo la línea en Claude Code. Si la sesión se corta o se llena, abre otra y pega **el mismo prompt**: continúa donde lo dejó, gracias a `docs/progreso-backend.md`.

En Claude Code web, cada sesión trabaja en su propia rama. Antes de abrir otra, fusiona el *pull request* de la anterior en `main`, o elige su rama al empezar. Si no, la sesión nueva no verá lo hecho.

---

Implementa el backend completo de mikraal, paquetes 00 a 14, y las colecciones de Bruno que prueban toda su funcionalidad. En esta tarea no construyas app móvil ni web.

**Antes de empezar**

1. Lee `CLAUDE.md`, `docs/paquetes/README.md`, `docs/decisiones-abiertas.md` y `docs/bruno.md`.
2. Si existe `docs/progreso-backend.md`, es que hay trabajo hecho: léelo, ejecuta `make test` para comprobar el estado real y sigue por el primer paquete sin terminar. Si no existe, créalo.
3. Comprueba que tienes Java 21, Docker en marcha, Node y `make`. Si falta algo que no puedas instalar, dímelo antes de escribir código.
4. Si esta sesión corre en la nube (Claude Code web): arranca tú el servicio de Docker si está parado y usa imágenes de Docker Hub o `ghcr.io`, también para Keycloak, porque `quay.io` puede estar bloqueado. La máquina tiene unos 16 GB de memoria y 30 GB de disco: levanta solo lo que necesites. Si la red bloquea algo imprescindible, dime el dominio exacto en lugar de buscar un rodeo.

**Alcance**

- De cada paquete, todo lo que corresponde al servidor: modelo, migraciones, reglas, estados, permisos, eventos, contratos OpenAPI, las dos API (`/v1/familia` y `/v1/kraal`), semillas y tests.
- Del paquete 01, solo lo que afecta al backend: versión mínima de la app, códigos de error estables e idioma de la persona.
- Los criterios de aceptación que hablan de pantallas, gestos o tiempos de uso quedan fuera. Los de permisos, estados, concurrencia, idempotencia, privacidad y fechas entran todos.
- Todo debe funcionar en local con datos inventados, sin cuentas en la nube ni credenciales reales.

**Decisiones**

- Construye con los supuestos de `docs/decisiones-abiertas.md`, incluidos los marcados como «bloquea». Aísla cada uno para que cambiarlo sea barato.
- Si encuentras una contradicción o una laguna que no esté ahí, elige la opción más reversible y más protectora con los datos, anótala en ese documento y sigue. Pregúntame solo si equivocarse obligaría a migrar datos o expondría datos personales.
- Lo que depende de terceros va detrás de una interfaz, con un adaptador local que funcione: claves de cifrado, almacenamiento, push y correo del grupo con Google o Microsoft. No escribas integraciones reales que no puedas probar; apúntalas como pendientes.
- No redactes textos legales: usa textos de muestra marcados «BORRADOR».

**Para cada paquete, en orden**

1. Lee su archivo entero y comprueba en el código que sus dependencias están hechas.
2. Escribe el contrato OpenAPI y los tests de los criterios de aceptación. Deben fallar por el motivo correcto antes de implementar.
3. Implementa respetando los límites entre módulos. Tests de integración con PostgreSQL y OpenFGA reales en contenedores, no simulados.
4. Añade el test de fuga entre grupos y el de permisos de cada endpoint.
5. Escribe las peticiones de Bruno según `docs/bruno.md` y ejecútalas contra el backend levantado.
6. Ejecuta `make test` y `make bruno` completos, no solo lo nuevo.
7. Revisa tu propio cambio buscando: datos de salud en logs, eventos o errores; permisos comprobados solo en el BFF; consultas sin grupo; condiciones de carrera; y endpoints sin petición de Bruno.
8. Actualiza `docs/progreso-backend.md` y la columna Backend de `docs/paquetes/README.md`, y haz un commit: `feat(04): inscripción nueva`. Después haz push de la rama de la sesión: si trabajas en la nube, lo que no se sube se puede perder. No fusiones nada en `main`; eso lo hago yo.

**Cuándo parar y esperar mi visto bueno**

- Al terminar el **00**: todo lo demás se apoya en él.
- Al terminar el **07**: es el de los datos de salud.
- Al terminar el **14**.
- Antes, si ves que la sesión se queda sin espacio para terminar bien el siguiente paquete: deja todo subido y dime que abra otra.

Entre esas paradas, continúa sin preguntar.

**No hagas trampas con el verde**

- No desactives, borres ni relajes un test para que pase. Si un test está mal, corrígelo y explica por qué.
- No des por hecho nada que no hayas ejecutado. Si algo no se ha podido comprobar, escríbelo como pendiente.
- No dejes `TODO` silenciosos: van a `docs/progreso-backend.md`.

**`docs/progreso-backend.md`** lleva, por paquete: estado, cada criterio de aceptación con el test o la petición que lo cubre, supuestos tomados, pendientes y cómo continuar. Escríbelo para alguien que no ha visto la sesión.

**En cada parada, cuéntame** qué funciona, el resultado real de `make test` y `make bruno`, qué supuestos has tomado, qué falta y qué debería revisar yo con más cuidado.

**Has terminado cuando**, en una copia limpia del repositorio, `make arriba && make semilla && make test && make bruno` acaba sin errores y `make bruno-cobertura` confirma que cada operación de los contratos tiene al menos una petición.

Empieza por leer la documentación y enséñame el plan del paquete 00. Cuando lo apruebe, sigue.

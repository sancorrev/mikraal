# 14 · Derechos sobre los datos y baja

**Objetivo:** la familia puede ver, llevarse, corregir y pedir que se borren sus datos sin escribir a nadie.

**Depende de:** 02–13 · **Módulos:** todos · **Sesiones:** 2–3

Necesario antes de publicar en las tiendas: si una app permite crear una cuenta, Apple y Google exigen poder eliminarla.

## Reglas

- El **grupo** es previsiblemente el responsable de los datos y mikraal, el encargado. Lo que afecta a los datos del grupo lo resuelve el grupo. Validarlo con asesoría legal.
- **Descargar** es inmediato y no necesita aprobación.
- **Rectificar** y **pedir la baja** van por solicitud de cambio.
- **Eliminar la cuenta** de mikraal y **darse de baja del grupo** son cosas distintas, y la app las explica por separado.
- Los datos se conservan 5 rondas como regla general. Las excepciones (contabilidad, firmas, auditoría, salud tras la baja) están pendientes de validación legal: se modelan como configuración por categoría, no en el código.
- Responder a una solicitud tiene plazo legal. Se enseña la fecha y se avisa al grupo antes.

## App: Familia > Tus datos y privacidad

- **Descargar mis datos:** de una persona o de toda la familia, en formato legible y en JSON. Se prepara, se avisa y el enlace caduca.
- **Quién ha visto la ficha de salud** (07).
- **Mis consentimientos**, con «Cambiar mi respuesta» (06).
- **Pedir una corrección** (08).
- **Darse de baja del grupo:** qué pasa, qué se conserva y por qué.
- **Eliminar mi cuenta:** vuelve a pedir identificarse. Si es el único tutor de un educando activo, lo explica y ofrece pedir antes la baja, pero **no impide** eliminarla.
- **Textos legales:** aviso legal, privacidad y cookies.

Cada tutor descarga lo que tiene derecho a ver. Los datos de contacto del otro tutor no se incluyen.

## Web del kraal

- **Solicitudes > Derechos:** con plazo, historial y resolución.
- **Tramitar una baja:** resumen de lo que se cierra (pertenencia, pagos futuros, accesos) y de lo que se conserva y hasta cuándo.

## Técnica

- Cada módulo implementa `ExportarDatosDe(persona)` y `SuprimirDatosDe(persona)`. Una prueba falla si aparece una tabla con datos personales que no declara cómo se exporta, se conserva y se suprime.
- Suprimir o anonimizar alcanza a ficheros, cachés y eventos archivados. Las copias de seguridad caducan con su propio plazo, que se explica.
- El proceso es una máquina de estados que se puede reanudar si falla a medias.

Evento: `acceso.cuenta-eliminada.v1`.

## Criterios de aceptación

- La descarga de Ana contiene lo de Lucía y Mario de todos los módulos construidos, y ningún dato de otra familia.
- Un tutor sin «ver la ficha» no recibe la ficha de salud en su descarga.
- El enlace de descarga solo funciona con la sesión de quien la pidió y deja de servir al caducar.
- Tras eliminar la cuenta no se puede entrar, y la ficha del educando sigue en el grupo.
- Con una cuenta vinculada a dos grupos, se avisa de que afecta a ambos.
- Si el proceso se interrumpe en el segundo módulo, al reanudar termina sin repetir lo hecho.
- Una tabla nueva con datos personales sin declarar hace fallar el build.

## Fuera

Caducidad automática de rondas para todo el grupo, consulta de auditoría completa y baja de un grupo entero.

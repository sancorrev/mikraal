# Decisiones abiertas y supuestos

Los paquetes funcionan con el supuesto de la tercera columna. Cuando Santiago cierre una, cámbiala aquí y en el paquete afectado.

**Fuentes, de mayor a menor peso:** instrucciones de Santiago del 18 de diciembre de 2026 (monorepo, sin microservicios, foco en familias) → registro de decisiones y ADR-000/001 → «Requisitos funcionales» del 2 de noviembre → ADR-004 (solo *Propuesto*) → documento de producto v1.0.

## Hay que decidir

| # | Cuestión | Supuesto con el que se construye | Afecta |
|---|---|---|---|
| D1 | **¿Cómo llega una familia nueva a su grupo?** | Propuesta, pendiente del visto bueno de Santiago: buscador de grupos con una ficha pública mínima. Encontrar un grupo no da acceso a nada; solo permite pedir plaza | 03, 04 · **bloquea 04** |
| D2 | **Validez de lo que firma la familia por una persona de 18 a 21 años.** Está decidido que la familia puede seguir actuando por ella. Falta que asesoría legal confirme si basta o si hace falta una autorización suya | Los derechos de la familia continúan. Al cumplir 18 se pide a la persona que los confirme, sin bloquear nada mientras tanto. Cada firma guarda si esa autorización existía | 03, 06, 07 · **bloquea producción** |
| D4 | **Proveedor de identidad** (taller 5, sin resultado registrado): Keycloak, Zitadel o Cognito | Código contra OIDC estándar. Keycloak solo en local | 02 · **bloquea producción** |
| D5 | **¿Basta la firma de un tutor** con custodia compartida? | Sí: firma cualquiera con el derecho de firmar, como en las pantallas. Consultar con asesoría legal | 06, 12 |
| D6 | **Textos legales** (privacidad, condiciones, consentimientos): los redacta un profesional | Textos de muestra marcados «BORRADOR». Un control impide publicar en producción mientras quede alguno | 02, 04, 06, 07 |
| D7 | **¿La plaza en una actividad se reserva antes de pagar?** La pantalla dice «Paso 2 de 3 · Inscrita» al final; los requisitos dicen que aceptar ya firma y genera el pago | Aceptar reserva la plaza. «Completa» es autorización firmada y pago verificado | 12, 13 |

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

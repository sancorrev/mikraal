/**
 * API de la app de familias: {@code /v1/familia/**}. Solo compone, adapta y pagina llamando a las interfaces
 * públicas de los módulos. Sin reglas de negocio, sin tablas y sin acceso a la base de datos. Tiene sus propios
 * tipos de respuesta: nunca usa un tipo de {@code bff.kraal}. Las pruebas de arquitectura lo comprueban.
 */
package app.mikraal.app.bff.familia;

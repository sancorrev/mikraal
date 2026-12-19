/**
 * Family app API: {@code /v1/family/**}. It only composes, adapts and paginates by calling the modules'
 * public interfaces. No business rules, no tables and no database access. It has its own
 * response types: it never uses a type from {@code bff.kraal}. The architecture tests check it.
 */
package app.mikraal.app.bff.family;

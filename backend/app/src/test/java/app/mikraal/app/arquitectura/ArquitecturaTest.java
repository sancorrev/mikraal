package app.mikraal.app.arquitectura;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Límites entre módulos y entre públicos. Se ejecuta en cada build. */
class ArquitecturaTest {

    static final List<String> MODULOS = List.of("acceso", "grupo", "tesoreria", "actividades");
    static JavaClasses clases;

    @BeforeAll
    static void importar() {
        clases = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("app.mikraal");
    }

    @Test
    void plataforma_no_conoce_ningun_modulo_ni_la_app() {
        noClasses().that().resideInAPackage("app.mikraal.plataforma..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "app.mikraal.acceso..", "app.mikraal.grupo..", "app.mikraal.tesoreria..",
                        "app.mikraal.actividades..", "app.mikraal.app..")
                .check(clases);
    }

    @Test
    void la_interfaz_publica_de_un_modulo_no_depende_de_nada_interno() {
        noClasses().that().resideInAPackage("app.mikraal.*.api..")
                .should().dependOnClassesThat().resideInAPackage("app.mikraal.*.interno..")
                .check(clases);
    }

    @Test
    void un_modulo_solo_usa_la_interfaz_publica_de_otro() {
        for (String m : MODULOS) {
            String[] otros = MODULOS.stream().filter(o -> !o.equals(m)).map(o -> "app.mikraal." + o + ".interno..")
                    .toArray(String[]::new);
            noClasses().that().resideInAPackage("app.mikraal." + m + ".interno..")
                    .should().dependOnClassesThat().resideInAnyPackage(otros)
                    .check(clases);
        }
    }

    @Test
    void la_app_no_usa_nada_interno_de_los_modulos() {
        noClasses().that().resideInAPackage("app.mikraal.app..")
                .should().dependOnClassesThat().resideInAPackage("app.mikraal.*.interno..")
                .check(clases);
    }

    @Test
    void los_bff_no_tocan_la_base_de_datos() {
        noClasses().that().resideInAPackage("app.mikraal.app.bff..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "java.sql..", "javax.sql..", "org.springframework.jdbc..", "com.zaxxer..", "org.flywaydb..",
                        "app.mikraal.plataforma.bd..", "app.mikraal.plataforma.outbox..", "app.mikraal.plataforma.cifrado..")
                .allowEmptyShould(true)
                .check(clases);
    }

    @Test
    void la_api_de_familias_no_usa_tipos_del_kraal_ni_al_reves() {
        noClasses().that().resideInAPackage("app.mikraal.app.bff.familia..")
                .should().dependOnClassesThat().resideInAPackage("app.mikraal.app.bff.kraal..")
                .allowEmptyShould(true)
                .check(clases);
        noClasses().that().resideInAPackage("app.mikraal.app.bff.kraal..")
                .should().dependOnClassesThat().resideInAPackage("app.mikraal.app.bff.familia..")
                .allowEmptyShould(true)
                .check(clases);
    }

    @Test
    void solo_acceso_habla_con_el_proveedor_de_permisos() {
        noClasses().that().resideOutsideOfPackage("app.mikraal.acceso.interno..")
                .should().dependOnClassesThat().haveSimpleNameContaining("OpenFga")
                .check(clases);
    }
}

package app.mikraal.app.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Boundaries between modules and between audiences. Runs on every build. */
class ArchitectureTest {

    static final List<String> MODULES = List.of("access", "groups", "treasury", "activities");
    static JavaClasses classes;

    @BeforeAll
    static void importIt() {
        classes = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("app.mikraal");
    }

    @Test
    void platform_knows_no_module_nor_the_app() {
        noClasses().that().resideInAPackage("app.mikraal.platform..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "app.mikraal.access..", "app.mikraal.groups..", "app.mikraal.treasury..",
                        "app.mikraal.activities..", "app.mikraal.app..")
                .check(classes);
    }

    @Test
    void a_module_public_interface_depends_on_nothing_internal() {
        noClasses().that().resideInAPackage("app.mikraal.*.api..")
                .should().dependOnClassesThat().resideInAPackage("app.mikraal.*.internal..")
                .check(classes);
    }

    @Test
    void a_module_only_uses_another_modules_public_interface() {
        for (String m : MODULES) {
            String[] others = MODULES.stream().filter(or -> !or.equals(m)).map(or -> "app.mikraal." + or + ".internal..")
                    .toArray(String[]::new);
            noClasses().that().resideInAPackage("app.mikraal." + m + ".internal..")
                    .should().dependOnClassesThat().resideInAnyPackage(others)
                    .check(classes);
        }
    }

    @Test
    void the_app_uses_nothing_internal_from_modules() {
        noClasses().that().resideInAPackage("app.mikraal.app..")
                .should().dependOnClassesThat().resideInAPackage("app.mikraal.*.internal..")
                .check(classes);
    }

    @Test
    void the_bffs_do_not_touch_the_database() {
        noClasses().that().resideInAPackage("app.mikraal.app.bff..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "java.sql..", "javax.sql..", "org.springframework.jdbc..", "com.zaxxer..", "org.flywaydb..",
                        "app.mikraal.platform.db..", "app.mikraal.platform.outbox..", "app.mikraal.platform.encryption..")
                .allowEmptyShould(true)
                .check(classes);
    }

    @Test
    void the_family_api_uses_no_kraal_types_and_vice_versa() {
        noClasses().that().resideInAPackage("app.mikraal.app.bff.family..")
                .should().dependOnClassesThat().resideInAPackage("app.mikraal.app.bff.kraal..")
                .allowEmptyShould(true)
                .check(classes);
        noClasses().that().resideInAPackage("app.mikraal.app.bff.kraal..")
                .should().dependOnClassesThat().resideInAPackage("app.mikraal.app.bff.family..")
                .allowEmptyShould(true)
                .check(classes);
    }

    @Test
    void only_access_talks_to_the_permission_provider() {
        noClasses().that().resideOutsideOfPackage("app.mikraal.access.internal..")
                .should().dependOnClassesThat().haveSimpleNameContaining("OpenFga")
                .check(classes);
    }
}

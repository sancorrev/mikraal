package app.mikraal.app.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noFields;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.pending.ReviewQueueProvider;
import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;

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

    /** A BFF only composes: who can do what is decided in the module, through its public interface. */
    @Test
    void the_bffs_decide_no_permissions() {
        noClasses().that().resideInAPackage("app.mikraal.app.bff..")
                .should().dependOnClassesThat().belongToAnyOf(Permissions.class, Relations.class, FgaObject.class, Tuple.class)
                .check(classes);
    }

    /** A new area of the summary is a new {@link ReviewQueueProvider} in its module: the controller knows none of them. */
    @Test
    void the_kraal_summary_knows_no_module_and_its_areas_live_in_theirs() {
        noClasses().that().haveNameMatching("app\\.mikraal\\.app\\.bff\\.kraal\\.SummaryController.*")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "app.mikraal.access..", "app.mikraal.groups..", "app.mikraal.treasury..", "app.mikraal.activities..")
                .check(classes);
        classes().that().implement(ReviewQueueProvider.class)
                .should().resideInAPackage("app.mikraal.*.internal..")
                .check(classes);
    }

    /** What is remembered never decides a write: only the reads of a BFF open a {@link RequestMemo}. */
    @Test
    void only_reads_of_a_bff_remember_while_they_answer() {
        methods().that(call(RequestMemo.class, "during"))
                .should().beDeclaredInClassesThat().resideInAPackage("app.mikraal.app.bff..")
                .andShould().beAnnotatedWith(GetMapping.class)
                .check(classes);
    }

    private static DescribedPredicate<JavaMethod> call(Class<?> owner, String name) {
        return DescribedPredicate.describe("call " + owner.getSimpleName() + "." + name,
                m -> m.getMethodCallsFromSelf().stream()
                        .anyMatch(c -> c.getTargetOwner().isEquivalentTo(owner) && c.getName().equals(name)));
    }

    @Test
    void dependencies_come_through_the_constructor() {
        noFields().should().beAnnotatedWith(Autowired.class)
                .orShould().beAnnotatedWith(Value.class)
                .check(classes);
    }
}

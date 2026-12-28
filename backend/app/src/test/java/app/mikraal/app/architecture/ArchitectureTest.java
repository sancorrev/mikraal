package app.mikraal.app.architecture;

import static com.tngtech.archunit.base.DescribedPredicate.not;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.belongToAnyOf;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.implement;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAPackage;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAnyPackage;
import static com.tngtech.archunit.core.domain.properties.HasName.Predicates.nameMatching;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noFields;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noMethods;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.HomeReadAhead;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.navigation.Destination;
import app.mikraal.platform.navigation.Entry;
import app.mikraal.platform.pending.PendingProvider;
import app.mikraal.platform.pending.ReviewQueueProvider;
import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.web.bind.annotation.GetMapping;

/** Boundaries between modules and between audiences. Runs on every build. */
class ArchitectureTest {

    static final List<String> MODULES = List.of("access", "groups", "treasury", "activities");
    private static final String GROUPS = "app.mikraal.groups.internal.";
    private static final String HOME_CONTROLLER = "app\\.mikraal\\.app\\.bff\\.family\\.HomeController.*";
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

    /** A new list of the kraal web's menu is a new {@link Destination} in its module, next to the operation that serves it. */
    @Test
    void the_destinations_of_the_kraal_are_declared_by_their_areas() {
        noClasses().that().resideOutsideOfPackage("app.mikraal.*.internal..")
                .should().callConstructor(Destination.class, String.class, int.class, Entry.class)
                .check(classes);
        noClasses().that().haveFullyQualifiedName(GROUPS + "KraalWorkspaceJdbc")
                .should().dependOnClassesThat().belongToAnyOf(Permissions.class, Relations.class)
                .check(classes);
    }

    /**
     * A new area of the family home is a new {@link PendingProvider} in its module: the controller knows none of them, only
     * who the account and its people are, the group and that there is something to read ahead.
     */
    @Test
    void the_family_home_knows_no_area_and_its_areas_live_in_their_modules() {
        noClasses().that().haveNameMatching(HOME_CONTROLLER)
                .should().dependOnClassesThat(resideInAnyPackage(
                        "app.mikraal.access..", "app.mikraal.groups..", "app.mikraal.treasury..", "app.mikraal.activities..")
                        .and(not(belongToAnyOf(Accounts.class, Families.class, Groups.class, HomeReadAhead.class))))
                .check(classes);
        classes().that().implement(PendingProvider.class)
                .should().resideInAPackage("app.mikraal.*.internal..")
                .check(classes);
    }

    /** What the areas look at first is asked for by the home, and by nobody else in its name. */
    @Test
    void only_the_family_home_reads_ahead() {
        noClasses().that().haveNameNotMatching(HOME_CONTROLLER).and().doNotImplement(HomeReadAhead.class)
                .and().doNotHaveFullyQualifiedName(GROUPS + "GroupsConfiguration")
                .should().dependOnClassesThat().areAssignableTo(HomeReadAhead.class)
                .check(classes);
    }

    /** HomeReads receives the areas as a list: of its module it knows only what every home needs. */
    @Test
    void the_reads_of_the_home_know_no_area() {
        noClasses().that().haveFullyQualifiedName(GROUPS + "HomeReads")
                .should().dependOnClassesThat(resideInAPackage("app.mikraal.groups..")
                        .and(not(belongToAnyOf(Groups.class, HomeReadAhead.class)))
                        .and(not(nameMatching("app\\.mikraal\\.groups\\.internal\\.(HomeReads|HomeFirstRead|DocumentAccess|Reads)(\\$.*)?"))))
                .check(classes);
    }

    /** They share one transaction: asking OpenFGA there would hold a connection others wait for (S187). */
    @Test
    void a_first_read_asks_for_no_permissions() {
        DescribedPredicate<JavaClass> area = implement(GROUPS + "HomeFirstRead");
        noMethods().that().haveName("firstRead").and().areDeclaredInClassesThat(area)
                .should(callAnyOf(Permissions.class.getName(), GROUPS + "DocumentAccess", GROUPS + "PendingScope"))
                .check(classes);
    }

    /** Declared as a plain PendingProvider, Spring would not find its first read, and the home would just be slower. */
    @Test
    void the_beans_of_the_areas_of_groups_say_their_class() {
        noMethods().that().areAnnotatedWith(Bean.class).and().areDeclaredInClassesThat().resideInAPackage("app.mikraal.groups.internal..")
                .should().haveRawReturnType(PendingProvider.class)
                .check(classes);
    }

    private static ArchCondition<JavaMethod> callAnyOf(String... owners) {
        Set<String> names = Set.of(owners);
        return new ArchCondition<>("call any of " + names) {
            @Override
            public void check(JavaMethod method, ConditionEvents events) {
                method.getMethodCallsFromSelf().forEach(c -> events.add(
                        new SimpleConditionEvent(c, names.contains(c.getTargetOwner().getName()), c.getDescription())));
            }
        };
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

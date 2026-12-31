package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.platform.personaldata.PersonalDataEraser;
import app.mikraal.platform.personaldata.PersonalDataExporter;
import app.mikraal.platform.personaldata.Retention;
import app.mikraal.platform.testing.PersonalDataInventory;
import app.mikraal.platform.testing.PersonalDataInventory.Table;
import app.mikraal.platform.testing.TestDatabase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Package 14. A table nobody has said what to do with stops the build. */
class PersonalDataInventoryTest extends IntegrationTest {

    @Autowired
    List<PersonalDataExporter> exporters;
    @Autowired
    List<PersonalDataEraser> erasers;

    static List<String> tables() throws Exception {
        List<String> r = new ArrayList<>();
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement(); ResultSet rs = s.executeQuery("""
                select table_schema || '.' || table_name from information_schema.tables where table_type = 'BASE TABLE'
                and table_schema in ('platform', 'access', 'groups', 'treasury', 'activities') and table_name <> 'flyway_schema_history'""")) {
            while (rs.next()) {
                r.add(rs.getString(1));
            }
        }
        return r;
    }

    @Test
    void every_table_is_in_the_inventory_once() throws Exception {
        assertThat(PersonalDataInventory.read().stream().map(Table::table).toList()).containsExactlyInAnyOrderElementsOf(tables());
    }

    @Test
    void every_table_says_its_category_and_what_happens_to_it() {
        Set<String> categories = new HashSet<>(List.of("none", "account"));
        Arrays.stream(Retention.Category.values()).forEach(c -> categories.add(c.key()));
        Set<String> outcomes = Set.of(PersonalDataInventory.ERASED, PersonalDataInventory.ANONYMIZED, PersonalDataInventory.KEPT, PersonalDataInventory.NONE);
        for (Table t : PersonalDataInventory.read()) {
            assertThat(categories).as(t.table()).contains(t.category());
            assertThat(outcomes).as(t.table()).contains(t.member(), t.account());
            if (t.export() == null) {
                assertThat(t.why()).as(t.table() + " is not exported and does not say why").isNotBlank();
            }
        }
    }

    @Test
    void the_copy_has_every_section_the_inventory_promises_and_no_other() {
        Set<String> promised = new HashSet<>();
        PersonalDataInventory.read().stream().map(Table::export).filter(java.util.Objects::nonNull).forEach(promised::add);
        Set<String> declared = new HashSet<>();
        exporters.forEach(e -> declared.addAll(e.sections()));
        assertThat(declared).isEqualTo(promised);
    }

    @Test
    void every_module_knows_how_to_export_and_to_erase() {
        assertThat(exporters.stream().map(PersonalDataExporter::module).toList()).containsExactlyInAnyOrder("access", "groups", "treasury", "activities");
        assertThat(erasers.stream().map(PersonalDataEraser::module).toList()).contains("access", "groups", "treasury", "activities");
        assertThat(erasers.stream().filter(PersonalDataEraser::last).map(PersonalDataEraser::module).toList()).containsExactly("groups");
    }
}

package app.mikraal.app;

import static app.mikraal.access.api.Relations.CAN_SIGN;
import static app.mikraal.access.api.Relations.CAN_VIEW;
import static app.mikraal.access.api.Relations.VIEW_HEALTH;
import static app.mikraal.app.testing.SeedData.accountId;
import static app.mikraal.app.testing.SeedData.group;
import static app.mikraal.app.testing.SeedData.person;
import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Sessions;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.db.DbProperties;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.Dispatcher;
import app.mikraal.platform.testing.TestDatabase;
import app.mikraal.platform.testing.LeakChecker;
import app.mikraal.platform.testing.MigrationReviewer;
import app.mikraal.platform.testing.TablesWithoutGroup;
import app.mikraal.platform.seed.Seeder;
import app.mikraal.platform.seed.Seed;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
/* First: other classes purge what the seed left finished. */
@org.junit.jupiter.api.Order(1)
class IsolationAndSeedTest extends IntegrationTest {

    static final List<String> SCHEMAS = List.of("platform", "access", "groups", "treasury", "activities");

    @Autowired
    List<Outbox> outboxes;
    @Autowired
    Dispatcher dispatcher;
    @Autowired
    FieldEncryption encryption;
    @Autowired
    Audit audit;
    @Autowired
    Permissions permissions;
    @Autowired
    Sessions sessions;
    @Autowired
    List<Seeder> seeders;

    /** Data in every group table of both groups, including those the seed leaves empty. */
    @BeforeAll
    void dataInEveryTable() {
        for (String g : List.of("brezo", "drago")) {
            CurrentContext.with(Context.ofAccount(accountId("marta"), group(g)).onBehalfOf("position:test"), () -> {
                for (Outbox ob : outboxes) {
                    ob.module().tx().inGroup(() -> ob.publish(
                            Event.of(ob.module().name() + ".test-done.v1", Map.of("thingId", Ids.newId().toString()))));
                }
                encryption.encrypt(Ids.newId(), "data", new FieldEncryption.Location("test", "c", Ids.newId()));
                audit.register("test", "consultar", Ids.newId(), null);
            });
            dataRights(group(g));
        }
        dispatcher.dispatch();
    }

    /** Package 14: a copy and an answered request of somebody of the group, as if the rest had happened. */
    private static void dataRights(UUID group) {
        UUID request = Ids.newId();
        String member = "(select person_id from groups.membership where tenant_id = '" + group + "' limit 1)";
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
            s.execute("insert into groups.data_export (id, tenant_id, account_id, language, status, requested_at, next_attempt_at) values ('"
                    + Ids.newId() + "', '" + group + "', '" + Ids.newId() + "', 'es-ES', 'failed', now(), now())");
            s.execute("insert into groups.rights_request (id, tenant_id, member_id, kind, status, account_id, submitter_person_id, capacity, submitted_at,"
                    + " answer_by, resolved_at) values ('" + request + "', '" + group + "', " + member + ", 'withdrawal', 'cancelled', '" + Ids.newId() + "', "
                    + member + ", 'guardian', now(), current_date, now())");
            s.execute("insert into groups.erasure_step (tenant_id, request_id, module, done_at) values ('" + group + "', '" + request + "', 'test', now())");
            s.execute("insert into groups.blocked_identity (tenant_id, person_id, content, keep_until, created_at) values ('" + group + "', '"
                    + Ids.newId() + "', '\\x00', current_date + 1, now())");
        } catch (java.sql.SQLException e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void all_migrations_pass_the_reviewer() throws Exception {
        try (Connection c = TestDatabase.superuser(TestDatabase.url())) {
            assertThat(MigrationReviewer.review(c, SCHEMAS, TablesWithoutGroup.read())).isEmpty();
        }
    }

    @Test
    void no_group_sees_or_touches_the_other_groups_rows_in_any_table() throws Exception {
        DbProperties p = TestDatabase.properties();
        List<TablesWithoutGroup.Input> list = TablesWithoutGroup.read();
        assertThat(LeakChecker.check(p.url(), p, SCHEMAS, list, group("brezo"), group("drago"))).isEmpty();
        assertThat(LeakChecker.check(p.url(), p, SCHEMAS, list, group("drago"), group("brezo"))).isEmpty();
    }

    @Test
    void account_person_links_are_visible_only_to_their_account_or_group() throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_app", "access_app")) {
            c.setAutoCommit(false);
            // Carmen sees her two links (Brezo and Drago) without a group set; nothing from anybody else.
            assertThat(visiblePeople(c, accountId("carmen"), null))
                    .containsExactlyInAnyOrder(person("brezo", "carmen"), person("drago", "carmen"));
            // Without account or group, nothing.
            assertThat(visiblePeople(c, null, null)).isEmpty();
            // With group Drago and no account: only Drago's links.
            assertThat(visiblePeople(c, null, group("drago")))
                    .containsExactlyInAnyOrder(person("drago", "carmen"), person("drago", "tomas"), person("drago", "ivan"),
                            person("drago", "aday"));
            // Ana does not see Carmen's.
            assertThat(visiblePeople(c, accountId("ana"), null)).containsExactly(person("brezo", "ana"));
        }
    }

    @Test
    void sessions_are_visible_only_to_their_account() throws Exception {
        String sid = sid();
        get("/v1/test/context", app.mikraal.app.testing.Tokens.of(SeedData.subject("ana"), sid));
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_app", "access_app")) {
            c.setAutoCommit(false);
            assertThat(count(c, accountId("ana"), null, "select count(*) from access.session where sid = '" + sid + "'")).isEqualTo(1);
            assertThat(count(c, accountId("javier"), null, "select count(*) from access.session where sid = '" + sid + "'")).isZero();
            assertThat(count(c, null, group("brezo"), "select count(*) from access.session")).isZero();
        }
    }

    @Test
    void the_active_group_of_each_web_is_visible_only_to_its_account_not_even_to_that_group() throws Exception {
        String sid = sid();
        sessions.resolve(SeedData.subject("ana"), sid, Optional.of("family"));
        sessions.setGroup(accountId("ana"), sid, Optional.of("family"), group("brezo"));
        String mine = "select count(*) from access.session_web_group where sid = '" + sid + "'";
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_app", "access_app")) {
            c.setAutoCommit(false);
            assertThat(count(c, accountId("ana"), null, mine)).isEqualTo(1);
            assertThat(count(c, accountId("javier"), null, mine)).isZero();
            assertThat(count(c, accountId("javier"), group("brezo"), mine)).isZero();
            assertThat(count(c, null, group("brezo"), mine)).isZero();
        }
    }

    @Test
    void the_seeded_permissions_follow_the_model() {
        UUID lucia = person("brezo", "lucia");
        assertThat(permissions.can(accountId("ana"), VIEW_HEALTH, FgaObject.member(lucia))).isTrue();
        assertThat(permissions.can(accountId("javier"), CAN_SIGN, FgaObject.member(lucia))).isTrue();
        assertThat(permissions.can(accountId("irene"), VIEW_HEALTH, FgaObject.member(lucia))).isTrue();
        assertThat(permissions.can(accountId("marta"), VIEW_HEALTH, FgaObject.member(lucia))).isTrue();
        // The secretary does not see health data; a section scouter neither.
        assertThat(permissions.can(accountId("pablo"), VIEW_HEALTH, FgaObject.member(lucia))).isFalse();
        assertThat(permissions.can(accountId("raul"), VIEW_HEALTH, FgaObject.member(lucia))).isFalse();
        // Sofía (18) is holder of her record; Daniel (17) has no account.
        UUID sofia = person("brezo", "sofia");
        assertThat(permissions.can(accountId("sofia"), VIEW_HEALTH, FgaObject.member(sofia))).isTrue();
        assertThat(permissions.can(accountId("sofia"), CAN_VIEW, FgaObject.member(lucia))).isFalse();
        // Between groups, nothing: Carmen is a scouter in Drago and a family in Brezo.
        assertThat(permissions.can(accountId("tomas"), VIEW_HEALTH, FgaObject.member(lucia))).isFalse();
        assertThat(permissions.can(accountId("carmen"), VIEW_HEALTH, FgaObject.member(person("brezo", "hugo")))).isTrue();
        assertThat(permissions.can(accountId("carmen"), VIEW_HEALTH, FgaObject.member(person("drago", "noa")))).isFalse();
        // Among the seed's people (other tests admit new members into Brezo in this same database): exactly
        // Brezo's members, and nobody from Drago.
        java.util.List<UUID> seedPeople = SeedData.SEED.list("groups").stream().flatMap(g -> g.list("people").stream())
                .map(p -> p.id("id")).toList();
        java.util.List<UUID> marta = permissions.objectsWith(accountId("marta"), VIEW_HEALTH, "member");
        assertThat(marta.stream().filter(seedPeople::contains).toList())
                .containsExactlyInAnyOrder(lucia, person("brezo", "mario"), sofia, person("brezo", "daniel"), person("brezo", "hugo"));
        assertThat(marta).doesNotContain(person("drago", "noa"), person("drago", "aday"));
    }

    @Test
    void the_seed_is_idempotent() throws Exception {
        Map<String, Long> before = count();
        Seed s = Seed.fromClasspath();
        seeders.stream().sorted(java.util.Comparator.comparingInt(Seeder::order)).forEach(x -> x.seed(s));
        assertThat(count()).isEqualTo(before);
        assertThat(before.get("groups.scout_group")).isEqualTo(2);
        assertThat(before.get("groups.section")).isEqualTo(12);
        // All seed accounts are there (other tests create more in the same database).
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement st = c.createStatement()) {
            String ids = SeedData.SEED.list("accounts").stream().map(n -> "'" + n.id("id") + "'")
                    .collect(java.util.stream.Collectors.joining(","));
            try (ResultSet rs = st.executeQuery("select count(*) from access.account c join access.account_data d on d.account_id = c.id where c.id in (" + ids + ")")) {
                rs.next();
                assertThat(rs.getInt(1)).isEqualTo(SeedData.SEED.list("accounts").size());
            }
        }
    }

    private Map<String, Long> count() throws Exception {
        Map<String, Long> r = new LinkedHashMap<>();
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
            for (String t : List.of("groups.scout_group", "groups.section", "groups.round", "groups.person", "groups.membership",
                    "groups.guardianship", "groups.position", "access.account", "access.account_data", "access.account_person")) {
                try (ResultSet rs = s.executeQuery("select count(*) from " + t)) {
                    rs.next();
                    r.put(t, rs.getLong(1));
                }
            }
        }
        return r;
    }

    private static List<UUID> visiblePeople(Connection c, UUID account, UUID tenant) throws Exception {
        set(c, account, tenant);
        List<UUID> r = new java.util.ArrayList<>();
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery("select person_id from access.account_person")) {
            while (rs.next()) {
                r.add(rs.getObject(1, UUID.class));
            }
        }
        c.rollback();
        return r;
    }

    private static long count(Connection c, UUID account, UUID tenant, String sql) throws Exception {
        set(c, account, tenant);
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            rs.next();
            return rs.getLong(1);
        } finally {
            c.rollback();
        }
    }

    private static void set(Connection c, UUID account, UUID tenant) throws Exception {
        try (var ps = c.prepareStatement("select set_config('app.account_id', ?, true), set_config('app.tenant_id', ?, true)")) {
            ps.setString(1, account == null ? "" : account.toString());
            ps.setString(2, tenant == null ? "" : tenant.toString());
            ps.execute();
        }
    }
}

package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.encryption.LocalKeyStore;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.EventReceived;
import app.mikraal.platform.outbox.Dispatcher;
import app.mikraal.platform.testing.TestDatabase;
import app.mikraal.platform.testing.LeakChecker;
import app.mikraal.platform.testing.MigrationReviewer;
import app.mikraal.platform.testing.TablesWithoutGroup;
import java.sql.Connection;
import java.sql.Statement;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Migration reviewer and leak test over the platform tables and the modules' common ones, plus the
 * tests that both detect what they must (a database is broken on purpose).
 */
class GroupIsolationTest {

    static final List<String> SCHEMAS = List.of("platform", "groups", "access");
    static final UUID BREZO = Ids.newId();
    static final UUID DRAGO = Ids.newId();

    /** New database with data in every group table, for both groups. */
    private static PlatformEnvironment withData() {
        PlatformEnvironment e = new PlatformEnvironment(TestDatabase.newDatabase(), 2);
        var encryption = new FieldEncryption(e.platform, new LocalKeyStore(Base64.getEncoder().encodeToString(new byte[32])), e.clock);
        var audit = new Audit(e.platform, e.clock);
        EventConsumer consumer = new EventConsumer() {
            public String name() {
                return "access.test";
            }

            public Set<String> types() {
                return Set.of("groups.test-done.v1");
            }

            public app.mikraal.platform.db.ModuleDb module() {
                return e.access;
            }

            public void process(EventReceived event) {
            }
        };
        // A consumer in a group so its processed table also has data.
        EventConsumer inGroup = new EventConsumer() {
            public String name() {
                return "groups.test";
            }

            public Set<String> types() {
                return Set.of("groups.test-done.v1");
            }

            public app.mikraal.platform.db.ModuleDb module() {
                return e.group;
            }

            public void process(EventReceived event) {
            }
        };
        for (UUID g : List.of(BREZO, DRAGO)) {
            CurrentContext.with(Context.ofAccount(Ids.newId(), g), () -> {
                e.group.tx().inGroup(() -> e.groupsOutbox.publish(Event.of("groups.test-done.v1", Map.of("thingId", g.toString()))));
                // One stays undelivered: the access outbox has no events in these tests, since access does not publish here,
                // so its outbox gets a row directly.
                e.access.tx().inGroup(() -> e.access.jdbc().sql(
                        "insert into outbox (id, tenant_id, type, schema_version, envelope, created_at, next_attempt_at) "
                        + "values (?, ?, 'access.test.v1', 1, '{}'::jsonb, now(), now())").params(Ids.newId(), g).update());
                encryption.encrypt(Ids.newId(), "x", new FieldEncryption.Location("t", "c", Ids.newId()));
                audit.register("test", "consultar", Ids.newId(), null);
            });
        }
        new Dispatcher(List.of(e.groupsOutbox), List.of(consumer, inGroup), () -> List.of(BREZO, DRAGO), e.errors, e.json, e.clock, 3)
                .dispatch();
        return e;
    }

    @Test
    void platform_and_common_migrations_pass_the_reviewer() throws Exception {
        try (PlatformEnvironment e = new PlatformEnvironment(TestDatabase.newDatabase(), 1);
             Connection c = TestDatabase.superuser(e.url)) {
            assertThat(MigrationReviewer.review(c, SCHEMAS, TablesWithoutGroup.read())).isEmpty();
        }
    }

    @Test
    void the_reviewer_rejects_tables_without_tenant_rls_or_policies_and_unsafe_views_or_functions() throws Exception {
        try (PlatformEnvironment e = new PlatformEnvironment(TestDatabase.newDatabase(), 1);
             Connection c = TestDatabase.superuser(e.url); Statement s = c.createStatement()) {
            s.execute("set role groups_owner");
            s.execute("create table groups.no_tenant (id uuid primary key)");
            s.execute("create table groups.nullable_tenant (id uuid primary key, tenant_id uuid)");
            s.execute("create table groups.no_rls (id uuid primary key, tenant_id uuid not null)");
            s.execute("create table groups.not_forced (id uuid primary key, tenant_id uuid not null)");
            s.execute("alter table groups.not_forced enable row level security");
            s.execute("create policy p on groups.not_forced using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) "
                      + "with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)");
            s.execute("create table groups.no_check (id uuid primary key, tenant_id uuid not null)");
            s.execute("alter table groups.no_check enable row level security");
            s.execute("alter table groups.no_check force row level security");
            s.execute("create policy p on groups.no_check for select using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)");
            s.execute("create table groups.permissive (id uuid primary key, tenant_id uuid not null)");
            s.execute("alter table groups.permissive enable row level security");
            s.execute("alter table groups.permissive force row level security");
            s.execute("create policy p on groups.permissive using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) "
                      + "with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)");
            s.execute("create policy open on groups.permissive using (true)");
            s.execute("create view groups.plain_view as select id from groups.no_rls");
            s.execute("create function groups.dangerous() returns int language sql security definer as 'select 1'");

            List<String> failures = MigrationReviewer.review(c, List.of("groups"), TablesWithoutGroup.read())
                    .stream().map(Object::toString).toList();

            assertThat(failures).contains(
                    "groups.no_tenant: no tenant_id uuid not null column",
                    "groups.nullable_tenant: no tenant_id uuid not null column",
                    "groups.no_rls: RLS not enabled",
                    "groups.no_rls: RLS not forced",
                    "groups.not_forced: RLS not forced",
                    "groups.no_check: no policy with USING and WITH CHECK on app.tenant_id",
                    "groups.permissive: permissive policy open that does not filter by app.tenant_id",
                    "groups.plain_view: view without security_invoker",
                    "groups.dangerous: SECURITY DEFINER function");
            assertThat(failures).noneMatch(f -> f.startsWith("groups.outbox") || f.startsWith("groups.processed_events"));
        }
    }

    @Test
    void no_group_sees_or_touches_another_groups_rows() throws Exception {
        try (PlatformEnvironment e = withData()) {
            assertThat(LeakChecker.check(e.url, e.properties, SCHEMAS, TablesWithoutGroup.read(), BREZO, DRAGO)).isEmpty();
            assertThat(LeakChecker.check(e.url, e.properties, SCHEMAS, TablesWithoutGroup.read(), DRAGO, BREZO)).isEmpty();
        }
    }

    @Test
    void removing_an_rls_policy_on_purpose_makes_the_leak_test_fail() throws Exception {
        try (PlatformEnvironment e = withData(); Connection c = TestDatabase.superuser(e.url);
             Statement s = c.createStatement()) {
            s.execute("set role groups_owner");
            s.execute("drop policy group_isolation on groups.outbox");
            s.execute("create policy open on groups.outbox using (true) with check (true)");

            List<String> failures = LeakChecker.check(e.url, e.properties, SCHEMAS, TablesWithoutGroup.read(), BREZO, DRAGO);
            assertThat(failures).anyMatch(f -> f.startsWith("groups.outbox: without group, visible"))
                    .anyMatch(f -> f.startsWith("groups.outbox: group B sees"))
                    .anyMatch(f -> f.startsWith("groups.outbox: group A moves"));
        }
    }

    @Test
    void disabling_rls_on_a_table_makes_the_leak_test_fail() throws Exception {
        try (PlatformEnvironment e = withData(); Connection c = TestDatabase.superuser(e.url);
             Statement s = c.createStatement()) {
            s.execute("set role platform_owner");
            s.execute("alter table platform.data_keys disable row level security");

            List<String> failures = LeakChecker.check(e.url, e.properties, SCHEMAS, TablesWithoutGroup.read(), BREZO, DRAGO);
            assertThat(failures).anyMatch(f -> f.startsWith("platform.data_keys: group B sees"));
        }
    }

    @Test
    void removing_the_policy_without_replacement_fails_the_leak_test_through_the_positive_control() throws Exception {
        try (PlatformEnvironment e = withData(); Connection c = TestDatabase.superuser(e.url);
             Statement s = c.createStatement()) {
            s.execute("set role access_owner");
            s.execute("drop policy group_isolation on access.processed_events");

            List<String> failures = LeakChecker.check(e.url, e.properties, SCHEMAS, TablesWithoutGroup.read(), BREZO, DRAGO);
            assertThat(failures).anyMatch(f -> f.startsWith("access.processed_events: group A sees none of its own rows"));
        }
    }
}

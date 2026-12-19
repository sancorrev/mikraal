package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.sql.Connection;
import java.sql.Statement;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.dao.PermissionDeniedDataAccessException;

class AuditTest {

    static PlatformEnvironment environment;
    static Audit audit;
    static final UUID BREZO = Ids.newId();

    @BeforeAll
    static void prepare() {
        environment = new PlatformEnvironment(TestDatabase.newDatabase(), 2);
        audit = new Audit(environment.platform, environment.clock);
    }

    @AfterAll
    static void close() {
        environment.close();
    }

    @Test
    void records_who_on_behalf_of_what_which_data_about_whom_when_and_why() {
        UUID account = Ids.newId();
        UUID person = Ids.newId();
        Context ctx = Context.ofAccount(account, BREZO).onBehalfOf("position:section-coordinator");
        UUID id = CurrentContext.with(ctx, () -> audit.register("health.details", "consultar", person, "acampada"));

        Map<String, Object> row = CurrentContext.with(ctx, () -> environment.platform.tx().inGroup(() ->
                environment.platform.jdbc().sql("select * from audit where id = ?").param(id).query().singleRow()));
        assertThat(row).containsEntry("account_id", account).containsEntry("on_behalf_of", "position:section-coordinator")
                .containsEntry("data", "health.details").containsEntry("action", "consultar")
                .containsEntry("subject_id", person).containsEntry("reason", "acampada")
                .containsEntry("tenant_id", BREZO);
        assertThat(row.get("occurred_at")).isNotNull();
    }

    @Test
    void is_insert_only_for_the_application() {
        UUID id = CurrentContext.with(Context.ofAccount(Ids.newId(), BREZO),
                () -> audit.register("health.details", "consultar", Ids.newId(), null));
        CurrentContext.with(Context.system(BREZO), () -> {
            assertThatThrownBy(() -> environment.platform.tx().inGroup(() ->
                    environment.platform.jdbc().sql("update audit set reason = 'x' where id = ?").param(id).update()))
                    .isInstanceOf(PermissionDeniedDataAccessException.class).hasMessageContaining("permission denied");
            assertThatThrownBy(() -> environment.platform.tx().inGroup(() ->
                    environment.platform.jdbc().sql("delete from audit where id = ?").param(id).update()))
                    .hasMessageContaining("permission denied");
        });
    }

    @Test
    void not_even_the_owner_role_can_modify_it() throws Exception {
        CurrentContext.with(Context.ofAccount(Ids.newId(), BREZO),
                () -> audit.register("health.details", "consultar", Ids.newId(), null));
        try (Connection c = java.sql.DriverManager.getConnection(environment.url, "platform_owner", "platform_owner");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + BREZO + "', false)");
            assertThatThrownBy(() -> s.executeUpdate("update platform.audit set reason = 'x'"))
                    .hasMessageContaining("insert only");
            assertThatThrownBy(() -> s.executeUpdate("delete from platform.audit"))
                    .hasMessageContaining("insert only");
        }
    }
}

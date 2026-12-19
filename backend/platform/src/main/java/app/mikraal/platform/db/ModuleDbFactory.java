package app.mikraal.platform.db;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;

/**
 * Creates each module's {@link ModuleDb}: applies its migrations with the owner role and opens the pool with the
 * application role.
 *
 * <p>Migrations of a module, in this order:
 * <ul>
 *   <li>{@code db/common/permissions}: application role privileges on the schema.</li>
 *   <li>{@code db/common/events}: outbox and processed events (domain modules only).</li>
 *   <li>{@code db/<module>}: the module's own.</li>
 * </ul>
 */
public final class ModuleDbFactory {

    private final DbProperties properties;

    public ModuleDbFactory(DbProperties properties) {
        this.properties = properties;
    }

    public DbProperties properties() {
        return properties;
    }

    /** Domain module: with outbox and processed-event log. */
    public ModuleDb createModule(String module) {
        return create(module, true);
    }

    public ModuleDb create(String module, boolean withEvents) {
        DbProperties.Credentials cred = properties.credentials(module);
        migrate(module, cred, withEvents);
        HikariConfig cfg = new HikariConfig();
        cfg.setPoolName("db-" + module);
        cfg.setJdbcUrl(properties.url());
        cfg.setUsername(cred.appUser());
        cfg.setPassword(cred.appKey());
        cfg.setMaximumPoolSize(properties.poolSize());
        cfg.setMinimumIdle(Math.min(1, properties.poolSize()));
        cfg.addDataSourceProperty("currentSchema", module);
        cfg.addDataSourceProperty("ApplicationName", "mikraal-" + module);
        return new ModuleDb(module, new HikariDataSource(cfg));
    }

    private void migrate(String module, DbProperties.Credentials cred, boolean withEvents) {
        List<String> locations = new ArrayList<>();
        locations.add("classpath:db/common/permissions");
        if (withEvents) {
            locations.add("classpath:db/common/events");
        }
        locations.add("classpath:db/" + module);
        Flyway.configure()
                .dataSource(properties.url(), cred.ownerUser(), cred.ownerKey())
                .schemas(module)
                .defaultSchema(module)
                .createSchemas(false)
                .locations(locations.toArray(String[]::new))
                .placeholders(Map.of("schema", module, "app_role", cred.appUser()))
                .failOnMissingLocations(false)
                .load()
                .migrate();
    }
}

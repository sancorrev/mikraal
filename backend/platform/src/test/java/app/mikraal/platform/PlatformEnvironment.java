package app.mikraal.platform;

import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.db.DbProperties;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import app.mikraal.platform.clock.AdjustableClock;
import java.time.Clock;
import tools.jackson.databind.json.JsonMapper;

/**
 * Platform and two module schemas (groups and access) with only the common migrations, on a real
 * database.
 */
final class PlatformEnvironment implements AutoCloseable {

    final String url;
    final DbProperties properties;
    final ModuleDb platform;
    final ModuleDb group;
    final ModuleDb access;
    final AdjustableClock clock = new AdjustableClock(Clock.systemUTC());
    final JsonMapper json = JsonMapper.builder().build();
    final SchemaRegistry schemas = new SchemaRegistry();
    final EventErrors errors;
    final Outbox groupsOutbox;

    PlatformEnvironment(String url, int pool) {
        this.url = url;
        this.properties = DbProperties.local(url, pool);
        ModuleDbFactory factory = new ModuleDbFactory(properties);
        this.platform = factory.create("platform", false);
        this.group = factory.createModule("groups");
        this.access = factory.createModule("access");
        this.errors = new EventErrors(platform, clock);
        this.groupsOutbox = new Outbox(group, schemas, errors, json, clock);
    }

    @Override
    public void close() {
        platform.close();
        group.close();
        access.close();
    }
}

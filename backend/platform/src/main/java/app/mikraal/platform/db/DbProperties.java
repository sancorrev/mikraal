package app.mikraal.platform.db;

import java.util.Map;
import java.util.Objects;

/**
 * PostgreSQL connection. Each module has an owner role (migrations) and an application role.
 *
 * @param url         JDBC URL of the database
 * @param poolSize    connections per module
 * @param credentials credentials per module
 */
public record DbProperties(String url, int poolSize, Map<String, Credentials> credentials) {

    public record Credentials(String appUser, String appKey, String ownerUser, String ownerKey) {
    }

    public DbProperties {
        Objects.requireNonNull(url, "Missing mikraal.db.url");
        credentials = Map.copyOf(credentials);
    }

    public Credentials credentials(String module) {
        Credentials c = credentials.get(module);
        if (c == null) {
            throw new IllegalStateException("Missing database credentials for module " + module);
        }
        return c;
    }

    /** Development credentials: role and password with the same name. Local and tests only. */
    public static DbProperties local(String url, int poolSize) {
        Map<String, Credentials> c = new java.util.HashMap<>();
        for (String m : new String[] {"platform", "access", "groups", "treasury", "activities"}) {
            c.put(m, new Credentials(m + "_app", m + "_app", m + "_owner", m + "_owner"));
        }
        return new DbProperties(url, poolSize, c);
    }

    public DbProperties withPoolSize(int size) {
        return new DbProperties(url, size, credentials);
    }
}

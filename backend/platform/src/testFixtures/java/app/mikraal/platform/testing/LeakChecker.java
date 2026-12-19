package app.mikraal.platform.testing;

import app.mikraal.platform.db.DbProperties;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Generic leak test over every group table, connecting with each module's application role
 * (without BYPASSRLS), as the backend does:
 * <ol>
 *   <li>without a group set: zero rows;</li>
 *   <li>as group A: sees A's rows (positive control: with no data the test is void) and none of another;</li>
 *   <li>as group B: no row of A, and cannot modify them;</li>
 *   <li>as A: cannot move one of its rows to B (WITH CHECK).</li>
 * </ol>
 */
public final class LeakChecker {

    private LeakChecker() {
    }

    public static List<String> check(String url, DbProperties properties, Collection<String> schemas,
                                         List<TablesWithoutGroup.Input> withoutGroup, UUID groupA, UUID groupB)
            throws SQLException {
        List<String> failures = new ArrayList<>();
        for (String schema : schemas) {
            DbProperties.Credentials cred = properties.credentials(schema);
            try (Connection c = DriverManager.getConnection(url, cred.appUser(), cred.appKey())) {
                for (String table : tablesWithGroup(c, schema, withoutGroup)) {
                    checkTable(c, schema + "." + table, groupA, groupB, failures);
                }
            }
        }
        return failures;
    }

    private static void checkTable(Connection c, String t, UUID a, UUID b, List<String> failures) throws SQLException {
        c.setAutoCommit(false);
        try {
            set(c, null);
            long withoutGroup = count(c, "select count(*) from " + t);
            if (withoutGroup != 0) {
                failures.add(t + ": without group, visible: " + withoutGroup + " rows");
            }
            c.rollback();

            set(c, a);
            long ofA = count(c, "select count(*) from " + t + " where tenant_id = '" + a + "'");
            long othersFromA = count(c, "select count(*) from " + t + " where tenant_id <> '" + a + "'");
            if (ofA == 0) {
                failures.add(t + ": group A sees none of its own rows (no data to test or the policy blocks it)");
            }
            if (othersFromA != 0) {
                failures.add(t + ": group A sees " + othersFromA + " rows of other groups");
            }
            c.rollback();

            set(c, b);
            long aFromB = count(c, "select count(*) from " + t + " where tenant_id = '" + a + "'");
            if (aFromB != 0) {
                failures.add(t + ": group B sees " + aFromB + " rows of group A");
            }
            int modified = update(c, "update " + t + " set tenant_id = tenant_id where tenant_id = '" + a + "'");
            if (modified > 0) {
                failures.add(t + ": group B modifies " + modified + " rows of group A");
            }
            c.rollback();

            set(c, a);
            int moved = update(c, "update " + t + " set tenant_id = '" + b + "' where tenant_id = '" + a + "'");
            if (moved > 0) {
                failures.add(t + ": group A moves " + moved + " rows to group B");
            }
            c.rollback();
        } finally {
            c.rollback();
            c.setAutoCommit(true);
        }
    }

    private static void set(Connection c, UUID tenant) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("select set_config('app.tenant_id', ?, true)")) {
            ps.setString(1, tenant == null ? "" : tenant.toString());
            ps.execute();
        }
    }

    private static long count(Connection c, String sql) throws SQLException {
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            rs.next();
            return rs.getLong(1);
        }
    }

    /** Modified rows, or 0 if the database prevents it (privileges, WITH CHECK or insert-only trigger). */
    private static int update(Connection c, String sql) throws SQLException {
        var point = c.setSavepoint();
        try (Statement s = c.createStatement()) {
            return s.executeUpdate(sql);
        } catch (SQLException e) {
            if ("42501".equals(e.getSQLState())) {
                c.rollback(point);
                return 0;
            }
            throw e;
        }
    }

    private static List<String> tablesWithGroup(Connection c, String schema, List<TablesWithoutGroup.Input> withoutGroup)
            throws SQLException {
        List<String> r = new ArrayList<>();
        try (PreparedStatement ps = c.prepareStatement("""
                select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = ? and c.relkind in ('r', 'p') order by 1""")) {
            ps.setString(1, schema);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    if (TablesWithoutGroup.search(withoutGroup, schema, rs.getString(1)).isEmpty()) {
                        r.add(rs.getString(1));
                    }
                }
            }
        }
        return r;
    }
}

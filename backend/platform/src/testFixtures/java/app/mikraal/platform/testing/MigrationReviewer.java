package app.mikraal.platform.testing;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Reviews the schema the migrations leave. It rejects:
 * <ul>
 *   <li>a table without {@code tenant_id uuid not null}, unless it is in the list of group-less tables;</li>
 *   <li>a group table without RLS enabled and forced;</li>
 *   <li>a group table without a policy for all operations with USING and WITH CHECK on
 *       {@code app.tenant_id}, or with a permissive policy that does not filter by group;</li>
 *   <li>a listed table marked {@code rls: account} without forced RLS and policies on {@code app.account_id};</li>
 *   <li>a view without {@code security_invoker};</li>
 *   <li>a {@code SECURITY DEFINER} function.</li>
 * </ul>
 */
public final class MigrationReviewer {

    public record Violation(String object, String reason) {
        @Override
        public String toString() {
            return object + ": " + reason;
        }
    }

    private MigrationReviewer() {
    }

    public static List<Violation> review(Connection c, Collection<String> schemas,
                                               List<TablesWithoutGroup.Input> withoutGroup) throws SQLException {
        List<Violation> failures = new ArrayList<>();
        for (String schema : schemas) {
            for (String table : tables(c, schema)) {
                String name = schema + "." + table;
                Optional<TablesWithoutGroup.Input> input = TablesWithoutGroup.search(withoutGroup, schema, table);
                if (input.isPresent()) {
                    if (input.get().rls() == TablesWithoutGroup.Rls.ACCOUNT) {
                        reviewRls(c, schema, table, name, failures);
                        if (!perAccountPolicy(c, schema, table)) {
                            failures.add(new Violation(name, "no policy on app.account_id with WITH CHECK"));
                        }
                    }
                    continue;
                }
                if (!tenantNotNull(c, schema, table)) {
                    failures.add(new Violation(name, "no tenant_id uuid not null column"));
                }
                reviewRls(c, schema, table, name, failures);
                if (!completePolicies(c, schema, table, "app.tenant_id")) {
                    failures.add(new Violation(name, "no policy with USING and WITH CHECK on app.tenant_id"));
                }
                for (String p : permissivePoliciesWithoutGroup(c, schema, table)) {
                    failures.add(new Violation(name, "permissive policy " + p + " that does not filter by app.tenant_id"));
                }
            }
            for (String view : viewsWithoutSecurityInvoker(c, schema)) {
                failures.add(new Violation(schema + "." + view, "view without security_invoker"));
            }
            for (String function : securityDefinerFunctions(c, schema)) {
                failures.add(new Violation(schema + "." + function, "SECURITY DEFINER function"));
            }
        }
        return failures;
    }

    private static void reviewRls(Connection c, String schema, String table, String name, List<Violation> failures)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select relrowsecurity, relforcerowsecurity from pg_class
                where oid = (quote_ident(?) || '.' || quote_ident(?))::regclass""")) {
            ps.setString(1, schema);
            ps.setString(2, table);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                if (!rs.getBoolean(1)) {
                    failures.add(new Violation(name, "RLS not enabled"));
                }
                if (!rs.getBoolean(2)) {
                    failures.add(new Violation(name, "RLS not forced"));
                }
            }
        }
    }

    private static List<String> tables(Connection c, String schema) throws SQLException {
        return list(c, """
                select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = ? and c.relkind in ('r', 'p') order by 1""", schema);
    }

    private static boolean tenantNotNull(Connection c, String schema, String table) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select 1 from information_schema.columns
                where table_schema = ? and table_name = ? and column_name = 'tenant_id'
                  and data_type = 'uuid' and is_nullable = 'NO'""")) {
            ps.setString(1, schema);
            ps.setString(2, table);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    /** There is a policy for all operations with USING and WITH CHECK mentioning the variable. */
    private static boolean completePolicies(Connection c, String schema, String table, String variable)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select 1 from pg_policies
                where schemaname = ? and tablename = ? and cmd = 'ALL'
                  and qual like '%' || ? || '%' and with_check like '%' || ? || '%'""")) {
            ps.setString(1, schema);
            ps.setString(2, table);
            ps.setString(3, variable);
            ps.setString(4, variable);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    /** Listed table protected by account: policy for everything with USING on app.account_id and WITH CHECK. */
    private static boolean perAccountPolicy(Connection c, String schema, String table) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select 1 from pg_policies
                where schemaname = ? and tablename = ? and cmd = 'ALL'
                  and qual like '%app.account_id%' and with_check is not null""")) {
            ps.setString(1, schema);
            ps.setString(2, table);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    private static List<String> permissivePoliciesWithoutGroup(Connection c, String schema, String table)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select policyname from pg_policies
                where schemaname = ? and tablename = ? and permissive = 'PERMISSIVE'
                  and (coalesce(qual, '') not like '%app.tenant_id%'
                       or (cmd in ('ALL', 'INSERT', 'UPDATE') and coalesce(with_check, qual, '') not like '%app.tenant_id%'))""")) {
            ps.setString(1, schema);
            ps.setString(2, table);
            List<String> r = new ArrayList<>();
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    r.add(rs.getString(1));
                }
            }
            return r;
        }
    }

    private static List<String> viewsWithoutSecurityInvoker(Connection c, String schema) throws SQLException {
        return list(c, """
                select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = ? and c.relkind in ('v', 'm')
                  and not coalesce(c.reloptions @> array['security_invoker=true'], false)""", schema);
    }

    private static List<String> securityDefinerFunctions(Connection c, String schema) throws SQLException {
        return list(c, """
                select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = ? and p.prosecdef""", schema);
    }

    private static List<String> list(Connection c, String sql, String param) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setString(1, param);
            List<String> r = new ArrayList<>();
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    r.add(rs.getString(1));
                }
            }
            return r;
        }
    }
}

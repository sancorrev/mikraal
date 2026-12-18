package app.mikraal.plataforma.pruebas;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Revisa el esquema que dejan las migraciones. Rechaza:
 * <ul>
 *   <li>una tabla sin {@code tenant_id uuid not null}, salvo que esté en la lista de tablas sin grupo;</li>
 *   <li>una tabla con grupo sin RLS activado y forzado;</li>
 *   <li>una tabla con grupo sin política para todas las operaciones con USING y WITH CHECK sobre
 *       {@code app.tenant_id}, o con una política permisiva que no filtre por grupo;</li>
 *   <li>una tabla de la lista marcada {@code rls: cuenta} sin RLS forzado ni políticas por {@code app.cuenta_id};</li>
 *   <li>una vista sin {@code security_invoker};</li>
 *   <li>una función {@code SECURITY DEFINER}.</li>
 * </ul>
 */
public final class RevisorDeMigraciones {

    public record Incumplimiento(String objeto, String motivo) {
        @Override
        public String toString() {
            return objeto + ": " + motivo;
        }
    }

    private RevisorDeMigraciones() {
    }

    public static List<Incumplimiento> revisar(Connection c, Collection<String> esquemas,
                                               List<TablasSinGrupo.Entrada> sinGrupo) throws SQLException {
        List<Incumplimiento> fallos = new ArrayList<>();
        for (String esquema : esquemas) {
            for (String tabla : tablas(c, esquema)) {
                String nombre = esquema + "." + tabla;
                Optional<TablasSinGrupo.Entrada> entrada = TablasSinGrupo.buscar(sinGrupo, esquema, tabla);
                if (entrada.isPresent()) {
                    if (entrada.get().rls() == TablasSinGrupo.Rls.CUENTA) {
                        revisarRls(c, esquema, tabla, nombre, fallos);
                        if (!politicaPorCuenta(c, esquema, tabla)) {
                            fallos.add(new Incumplimiento(nombre, "sin política por app.cuenta_id con WITH CHECK"));
                        }
                    }
                    continue;
                }
                if (!tenantNoNulo(c, esquema, tabla)) {
                    fallos.add(new Incumplimiento(nombre, "sin columna tenant_id uuid not null"));
                }
                revisarRls(c, esquema, tabla, nombre, fallos);
                if (!politicasCompletas(c, esquema, tabla, "app.tenant_id")) {
                    fallos.add(new Incumplimiento(nombre, "sin política con USING y WITH CHECK sobre app.tenant_id"));
                }
                for (String p : politicasPermisivasSinGrupo(c, esquema, tabla)) {
                    fallos.add(new Incumplimiento(nombre, "política permisiva " + p + " que no filtra por app.tenant_id"));
                }
            }
            for (String vista : vistasSinSecurityInvoker(c, esquema)) {
                fallos.add(new Incumplimiento(esquema + "." + vista, "vista sin security_invoker"));
            }
            for (String funcion : funcionesSecurityDefiner(c, esquema)) {
                fallos.add(new Incumplimiento(esquema + "." + funcion, "función SECURITY DEFINER"));
            }
        }
        return fallos;
    }

    private static void revisarRls(Connection c, String esquema, String tabla, String nombre, List<Incumplimiento> fallos)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select relrowsecurity, relforcerowsecurity from pg_class
                where oid = (quote_ident(?) || '.' || quote_ident(?))::regclass""")) {
            ps.setString(1, esquema);
            ps.setString(2, tabla);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                if (!rs.getBoolean(1)) {
                    fallos.add(new Incumplimiento(nombre, "RLS no activado"));
                }
                if (!rs.getBoolean(2)) {
                    fallos.add(new Incumplimiento(nombre, "RLS no forzado"));
                }
            }
        }
    }

    private static List<String> tablas(Connection c, String esquema) throws SQLException {
        return lista(c, """
                select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = ? and c.relkind in ('r', 'p') order by 1""", esquema);
    }

    private static boolean tenantNoNulo(Connection c, String esquema, String tabla) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select 1 from information_schema.columns
                where table_schema = ? and table_name = ? and column_name = 'tenant_id'
                  and data_type = 'uuid' and is_nullable = 'NO'""")) {
            ps.setString(1, esquema);
            ps.setString(2, tabla);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    /** Hay una política para todas las operaciones con USING y WITH CHECK que mencionan la variable. */
    private static boolean politicasCompletas(Connection c, String esquema, String tabla, String variable)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select 1 from pg_policies
                where schemaname = ? and tablename = ? and cmd = 'ALL'
                  and qual like '%' || ? || '%' and with_check like '%' || ? || '%'""")) {
            ps.setString(1, esquema);
            ps.setString(2, tabla);
            ps.setString(3, variable);
            ps.setString(4, variable);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    /** Tabla de la lista protegida por cuenta: política para todo con USING por app.cuenta_id y con WITH CHECK. */
    private static boolean politicaPorCuenta(Connection c, String esquema, String tabla) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select 1 from pg_policies
                where schemaname = ? and tablename = ? and cmd = 'ALL'
                  and qual like '%app.cuenta_id%' and with_check is not null""")) {
            ps.setString(1, esquema);
            ps.setString(2, tabla);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    private static List<String> politicasPermisivasSinGrupo(Connection c, String esquema, String tabla)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("""
                select policyname from pg_policies
                where schemaname = ? and tablename = ? and permissive = 'PERMISSIVE'
                  and (coalesce(qual, '') not like '%app.tenant_id%'
                       or (cmd in ('ALL', 'INSERT', 'UPDATE') and coalesce(with_check, qual, '') not like '%app.tenant_id%'))""")) {
            ps.setString(1, esquema);
            ps.setString(2, tabla);
            List<String> r = new ArrayList<>();
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    r.add(rs.getString(1));
                }
            }
            return r;
        }
    }

    private static List<String> vistasSinSecurityInvoker(Connection c, String esquema) throws SQLException {
        return lista(c, """
                select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = ? and c.relkind in ('v', 'm')
                  and not coalesce(c.reloptions @> array['security_invoker=true'], false)""", esquema);
    }

    private static List<String> funcionesSecurityDefiner(Connection c, String esquema) throws SQLException {
        return lista(c, """
                select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = ? and p.prosecdef""", esquema);
    }

    private static List<String> lista(Connection c, String sql, String param) throws SQLException {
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

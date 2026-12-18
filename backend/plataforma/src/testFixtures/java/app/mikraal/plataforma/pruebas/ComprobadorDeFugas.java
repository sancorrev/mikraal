package app.mikraal.plataforma.pruebas;

import app.mikraal.plataforma.bd.PropiedadesBd;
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
 * Test de fuga genérico sobre todas las tablas con grupo, conectando con el rol de aplicación de cada módulo
 * (sin BYPASSRLS), como lo hace el backend:
 * <ol>
 *   <li>sin grupo fijado: cero filas;</li>
 *   <li>como el grupo A: ve filas de A (control positivo: si no hay datos, la prueba no vale) y ninguna de otro;</li>
 *   <li>como el grupo B: ninguna fila de A, y no puede modificarlas;</li>
 *   <li>como A: no puede mover una fila suya a B (WITH CHECK).</li>
 * </ol>
 */
public final class ComprobadorDeFugas {

    private ComprobadorDeFugas() {
    }

    public static List<String> comprobar(String url, PropiedadesBd propiedades, Collection<String> esquemas,
                                         List<TablasSinGrupo.Entrada> sinGrupo, UUID grupoA, UUID grupoB)
            throws SQLException {
        List<String> fallos = new ArrayList<>();
        for (String esquema : esquemas) {
            PropiedadesBd.Credenciales cred = propiedades.credenciales(esquema);
            try (Connection c = DriverManager.getConnection(url, cred.usuarioApp(), cred.claveApp())) {
                for (String tabla : tablasConGrupo(c, esquema, sinGrupo)) {
                    comprobarTabla(c, esquema + "." + tabla, grupoA, grupoB, fallos);
                }
            }
        }
        return fallos;
    }

    private static void comprobarTabla(Connection c, String t, UUID a, UUID b, List<String> fallos) throws SQLException {
        c.setAutoCommit(false);
        try {
            fijar(c, null);
            long sinGrupo = contar(c, "select count(*) from " + t);
            if (sinGrupo != 0) {
                fallos.add(t + ": sin grupo se ven " + sinGrupo + " filas");
            }
            c.rollback();

            fijar(c, a);
            long deA = contar(c, "select count(*) from " + t + " where tenant_id = '" + a + "'");
            long otrasDesdeA = contar(c, "select count(*) from " + t + " where tenant_id <> '" + a + "'");
            if (deA == 0) {
                fallos.add(t + ": el grupo A no ve ninguna fila suya (no hay datos para probar o la política lo impide)");
            }
            if (otrasDesdeA != 0) {
                fallos.add(t + ": el grupo A ve " + otrasDesdeA + " filas de otros grupos");
            }
            c.rollback();

            fijar(c, b);
            long deADesdeB = contar(c, "select count(*) from " + t + " where tenant_id = '" + a + "'");
            if (deADesdeB != 0) {
                fallos.add(t + ": el grupo B ve " + deADesdeB + " filas del grupo A");
            }
            int modificadas = actualizar(c, "update " + t + " set tenant_id = tenant_id where tenant_id = '" + a + "'");
            if (modificadas > 0) {
                fallos.add(t + ": el grupo B modifica " + modificadas + " filas del grupo A");
            }
            c.rollback();

            fijar(c, a);
            int movidas = actualizar(c, "update " + t + " set tenant_id = '" + b + "' where tenant_id = '" + a + "'");
            if (movidas > 0) {
                fallos.add(t + ": el grupo A mueve " + movidas + " filas al grupo B");
            }
            c.rollback();
        } finally {
            c.rollback();
            c.setAutoCommit(true);
        }
    }

    private static void fijar(Connection c, UUID tenant) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("select set_config('app.tenant_id', ?, true)")) {
            ps.setString(1, tenant == null ? "" : tenant.toString());
            ps.execute();
        }
    }

    private static long contar(Connection c, String sql) throws SQLException {
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            rs.next();
            return rs.getLong(1);
        }
    }

    /** Filas modificadas, o 0 si la base de datos lo impide (permisos, WITH CHECK o trigger de solo inserción). */
    private static int actualizar(Connection c, String sql) throws SQLException {
        var punto = c.setSavepoint();
        try (Statement s = c.createStatement()) {
            return s.executeUpdate(sql);
        } catch (SQLException e) {
            if ("42501".equals(e.getSQLState())) {
                c.rollback(punto);
                return 0;
            }
            throw e;
        }
    }

    private static List<String> tablasConGrupo(Connection c, String esquema, List<TablasSinGrupo.Entrada> sinGrupo)
            throws SQLException {
        List<String> r = new ArrayList<>();
        try (PreparedStatement ps = c.prepareStatement("""
                select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = ? and c.relkind in ('r', 'p') order by 1""")) {
            ps.setString(1, esquema);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    if (TablasSinGrupo.buscar(sinGrupo, esquema, rs.getString(1)).isEmpty()) {
                        r.add(rs.getString(1));
                    }
                }
            }
        }
        return r;
    }
}

package app.mikraal.plataforma.bd;

import java.util.Map;
import java.util.Objects;

/**
 * Conexión a PostgreSQL. Cada módulo tiene un rol dueño (migraciones) y un rol de aplicación.
 *
 * @param url          URL JDBC de la base de datos
 * @param tamanoPool   conexiones por módulo
 * @param credenciales credenciales por módulo
 */
public record PropiedadesBd(String url, int tamanoPool, Map<String, Credenciales> credenciales) {

    public record Credenciales(String usuarioApp, String claveApp, String usuarioDueno, String claveDueno) {
    }

    public PropiedadesBd {
        Objects.requireNonNull(url, "Falta mikraal.bd.url");
        credenciales = Map.copyOf(credenciales);
    }

    public Credenciales credenciales(String modulo) {
        Credenciales c = credenciales.get(modulo);
        if (c == null) {
            throw new IllegalStateException("Faltan las credenciales de base de datos del módulo " + modulo);
        }
        return c;
    }

    /** Credenciales de desarrollo: rol y contraseña con el mismo nombre. Solo local y tests. */
    public static PropiedadesBd local(String url, int tamanoPool) {
        Map<String, Credenciales> c = new java.util.HashMap<>();
        for (String m : new String[] {"plataforma", "acceso", "grupo", "tesoreria", "actividades"}) {
            c.put(m, new Credenciales(m + "_app", m + "_app", m + "_dueno", m + "_dueno"));
        }
        return new PropiedadesBd(url, tamanoPool, c);
    }

    public PropiedadesBd conTamanoPool(int tamano) {
        return new PropiedadesBd(url, tamano, credenciales);
    }
}

package app.mikraal.plataforma.pruebas;

import app.mikraal.plataforma.bd.PropiedadesBd;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.concurrent.atomic.AtomicInteger;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * PostgreSQL 17 real en un contenedor, con los roles y esquemas de {@code infra/local/postgres}. Se arranca una
 * vez por proceso de pruebas. Las pruebas que rompen cosas a propósito piden una base de datos nueva.
 */
public final class BaseDeDatosDePrueba {

    private static final String SCRIPT = "bd-local/01-roles-y-esquemas.sql";
    private static final PostgreSQLContainer PG = new PostgreSQLContainer("postgres:17-alpine")
            .withDatabaseName("mikraal")
            .withUsername("postgres")
            .withPassword("postgres")
            .withInitScript(SCRIPT);
    private static final AtomicInteger CONTADOR = new AtomicInteger();

    static {
        PG.start();
    }

    private BaseDeDatosDePrueba() {
    }

    public static String url() {
        return PG.getJdbcUrl();
    }

    public static PropiedadesBd propiedades() {
        return PropiedadesBd.local(url(), 5);
    }

    /** Conexión de superusuario: solo para preparar y revisar, nunca para comprobar permisos. */
    public static Connection superusuario(String url) throws SQLException {
        return DriverManager.getConnection(url, "postgres", "postgres");
    }

    /** Base de datos nueva, con sus esquemas pero sin migraciones. Devuelve su URL JDBC. */
    public static String nuevaBaseDeDatos() {
        String nombre = "prueba_" + CONTADOR.incrementAndGet() + "_" + ProcessHandle.current().pid();
        try (Connection c = superusuario(url()); Statement s = c.createStatement()) {
            s.execute("create database " + nombre);
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
        String nueva = url().replace("/mikraal", "/" + nombre);
        try (Connection c = superusuario(nueva); Statement s = c.createStatement()) {
            s.execute(script());
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
        return nueva;
    }

    private static String script() {
        try (InputStream in = BaseDeDatosDePrueba.class.getClassLoader().getResourceAsStream(SCRIPT)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}

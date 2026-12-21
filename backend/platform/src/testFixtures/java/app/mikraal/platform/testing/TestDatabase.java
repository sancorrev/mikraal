package app.mikraal.platform.testing;

import app.mikraal.platform.db.DbProperties;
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
 * Real PostgreSQL 17 in a container, with the roles and schemas from {@code infra/local/postgres}. Started
 * once per test process. Tests that break things on purpose ask for a new database.
 */
public final class TestDatabase {

    private static final String SCRIPT = "local-db/01-roles-and-schemas.sql";
    private static final PostgreSQLContainer PG = new PostgreSQLContainer("postgres:17-alpine")
            .withDatabaseName("mikraal")
            .withUsername("postgres")
            .withPassword("postgres")
            .withInitScript(SCRIPT);
    private static final AtomicInteger COUNTER = new AtomicInteger();

    static {
        PG.start();
    }

    private TestDatabase() {
    }

    public static String url() {
        return PG.getJdbcUrl();
    }

    public static DbProperties properties() {
        return DbProperties.local(url(), 5);
    }

    /** Superuser connection: only to prepare and review, never to check permissions. */
    public static Connection superuser(String url) throws SQLException {
        return DriverManager.getConnection(url, "postgres", "postgres");
    }

    /**
     * A full plain-text dump of the main database with {@code pg_dump}, as an operator would take it: to check that
     * data that must be encrypted never appears in plain text.
     */
    public static String dump() {
        try {
            org.testcontainers.containers.Container.ExecResult r = PG.execInContainer("pg_dump", "-U", "postgres", "--no-owner",
                    "mikraal");
            if (r.getExitCode() != 0) {
                throw new IllegalStateException("pg_dump failed: " + r.getStderr());
            }
            return r.getStdout();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    /** New database, with its schemas but no migrations. Returns its JDBC URL. */
    public static String newDatabase() {
        String name = "test_" + COUNTER.incrementAndGet() + "_" + ProcessHandle.current().pid();
        try (Connection c = superuser(url()); Statement s = c.createStatement()) {
            s.execute("create database " + name);
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
        String newOne = url().replace("/mikraal", "/" + name);
        try (Connection c = superuser(newOne); Statement s = c.createStatement()) {
            s.execute(script());
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
        return newOne;
    }

    private static String script() {
        try (InputStream in = TestDatabase.class.getClassLoader().getResourceAsStream(SCRIPT)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}

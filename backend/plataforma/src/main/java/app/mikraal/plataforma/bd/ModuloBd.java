package app.mikraal.plataforma.bd;

import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Acceso a la base de datos de un módulo: su esquema, su rol de aplicación (sin BYPASSRLS), su pool y su
 * gestor de transacciones. Cada módulo solo tiene permisos sobre su propio esquema: un join con otro esquema
 * falla en la base de datos.
 */
public final class ModuloBd implements AutoCloseable {

    private final String nombre;
    private final HikariDataSource dataSource;
    private final GestorTransacciones gestor;
    private final Transacciones transacciones;
    private final JdbcClient jdbc;

    ModuloBd(String nombre, HikariDataSource dataSource) {
        this.nombre = nombre;
        this.dataSource = dataSource;
        this.gestor = new GestorTransacciones(nombre, dataSource);
        this.transacciones = new Transacciones(gestor);
        this.jdbc = JdbcClient.create(dataSource);
    }

    public String nombre() {
        return nombre;
    }

    /** Nombre del esquema de PostgreSQL, que coincide con el del módulo. */
    public String esquema() {
        return nombre;
    }

    public DataSource dataSource() {
        return dataSource;
    }

    public GestorTransacciones gestor() {
        return gestor;
    }

    public Transacciones tx() {
        return transacciones;
    }

    public JdbcClient jdbc() {
        return jdbc;
    }

    @Override
    public void close() {
        dataSource.close();
    }
}

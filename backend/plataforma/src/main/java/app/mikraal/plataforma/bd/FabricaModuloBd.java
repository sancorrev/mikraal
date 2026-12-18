package app.mikraal.plataforma.bd;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;

/**
 * Crea el {@link ModuloBd} de cada módulo: aplica sus migraciones con el rol dueño y abre el pool con el rol
 * de aplicación.
 *
 * <p>Migraciones de un módulo, en este orden:
 * <ul>
 *   <li>{@code db/comun/permisos}: permisos del rol de aplicación sobre el esquema.</li>
 *   <li>{@code db/comun/eventos}: outbox y eventos procesados (solo los módulos de dominio).</li>
 *   <li>{@code db/<modulo>}: las del propio módulo.</li>
 * </ul>
 */
public final class FabricaModuloBd {

    private final PropiedadesBd propiedades;

    public FabricaModuloBd(PropiedadesBd propiedades) {
        this.propiedades = propiedades;
    }

    public PropiedadesBd propiedades() {
        return propiedades;
    }

    /** Módulo de dominio: con outbox y registro de eventos procesados. */
    public ModuloBd crearModulo(String modulo) {
        return crear(modulo, true);
    }

    public ModuloBd crear(String modulo, boolean conEventos) {
        PropiedadesBd.Credenciales cred = propiedades.credenciales(modulo);
        migrar(modulo, cred, conEventos);
        HikariConfig cfg = new HikariConfig();
        cfg.setPoolName("bd-" + modulo);
        cfg.setJdbcUrl(propiedades.url());
        cfg.setUsername(cred.usuarioApp());
        cfg.setPassword(cred.claveApp());
        cfg.setMaximumPoolSize(propiedades.tamanoPool());
        cfg.setMinimumIdle(Math.min(1, propiedades.tamanoPool()));
        cfg.addDataSourceProperty("currentSchema", modulo);
        cfg.addDataSourceProperty("ApplicationName", "mikraal-" + modulo);
        return new ModuloBd(modulo, new HikariDataSource(cfg));
    }

    private void migrar(String modulo, PropiedadesBd.Credenciales cred, boolean conEventos) {
        List<String> ubicaciones = new ArrayList<>();
        ubicaciones.add("classpath:db/comun/permisos");
        if (conEventos) {
            ubicaciones.add("classpath:db/comun/eventos");
        }
        ubicaciones.add("classpath:db/" + modulo);
        Flyway.configure()
                .dataSource(propiedades.url(), cred.usuarioDueno(), cred.claveDueno())
                .schemas(modulo)
                .defaultSchema(modulo)
                .createSchemas(false)
                .locations(ubicaciones.toArray(String[]::new))
                .placeholders(Map.of("esquema", modulo, "rol_app", cred.usuarioApp()))
                .failOnMissingLocations(false)
                .load()
                .migrate();
    }
}

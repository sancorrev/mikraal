package app.mikraal.acceso.interno;

import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Condiciones;
import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.ProveedorDeIdentidad;
import app.mikraal.acceso.api.Sesiones;
import app.mikraal.plataforma.bd.FabricaModuloBd;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.outbox.ErroresDeEventos;
import app.mikraal.plataforma.outbox.Outbox;
import app.mikraal.plataforma.outbox.RegistroDeEsquemas;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
class ConfiguracionAcceso {

    @Bean(destroyMethod = "close")
    ModuloBd accesoBd(FabricaModuloBd fabrica) {
        return fabrica.crearModulo("acceso");
    }

    @Bean
    Outbox accesoOutbox(@Qualifier("accesoBd") ModuloBd bd, RegistroDeEsquemas esquemas, ErroresDeEventos errores,
                        JsonMapper json, Clock reloj) {
        return new Outbox(bd, esquemas, errores, json, reloj);
    }

    @Bean
    OpenFgaCliente openFgaCliente(Environment env, JsonMapper json) {
        OpenFgaCliente c = new OpenFgaCliente(env.getRequiredProperty("mikraal.permisos.openfga.url"),
                env.getProperty("mikraal.permisos.openfga.almacen", "mikraal"), json);
        c.preparar();
        return c;
    }

    @Bean
    Permisos permisos(OpenFgaCliente fga) {
        return new PermisosOpenFga(fga);
    }

    @Bean
    Condiciones condiciones(Environment env) {
        return CondicionesConfiguradas.de(env.getRequiredProperty("mikraal.condiciones.version"),
                env.getRequiredProperty("mikraal.condiciones.url-condiciones"),
                env.getRequiredProperty("mikraal.condiciones.url-privacidad"),
                env.getProperty("mikraal.condiciones.permitir-borrador", Boolean.class, false));
    }

    /** Keycloak si está configurado (local); si no, un proveedor que no puede cerrar sesiones y lo dice. */
    @Bean
    ProveedorDeIdentidad proveedorDeIdentidad(Environment env, JsonMapper json) {
        String url = env.getProperty("mikraal.idp.keycloak.url");
        if (url == null || url.isBlank()) {
            return sujeto -> {
                throw new IllegalStateException("No hay proveedor de identidad configurado (D4)");
            };
        }
        return new ProveedorKeycloak(url, env.getRequiredProperty("mikraal.idp.keycloak.realm"),
                env.getRequiredProperty("mikraal.idp.keycloak.cliente"), env.getRequiredProperty("mikraal.idp.keycloak.secreto"), json);
    }

    @Bean
    Cuentas cuentas(@Qualifier("accesoBd") ModuloBd bd, @Qualifier("accesoOutbox") Outbox outbox, Condiciones condiciones,
                    ProveedorDeIdentidad proveedor, Clock reloj) {
        return new CuentasJdbc(bd, outbox, condiciones, proveedor, reloj);
    }

    @Bean
    Sesiones sesiones(@Qualifier("accesoBd") ModuloBd bd, Clock reloj) {
        return new SesionesJdbc(bd, reloj);
    }

    @Bean
    app.mikraal.plataforma.outbox.ConsumidorDeEventos vinculosYDerechos(@Qualifier("accesoBd") ModuloBd bd,
            @Qualifier("accesoOutbox") Outbox outbox, Permisos permisos, Clock reloj) {
        return new VinculosYDerechos(bd, outbox, permisos, reloj);
    }
}
